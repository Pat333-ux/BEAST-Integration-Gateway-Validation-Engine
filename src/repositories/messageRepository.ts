
import { databasePool } from "../config/database.js";
import type {
  IntegrationMessage,
  IntegrationMessageStatus,
  DeliveryAttempt
} from "../types/integration.js";

type DateValue = Date | string;

interface MessageRow {
  message_id: string;
  endpoint_id: string;
  organization_id: string;
  event_type: string;
  payload: Record<string, unknown>;
  status: IntegrationMessageStatus;
  idempotency_key: string;
  attempt_count: number;
  next_attempt_at: DateValue | null;
  last_error: string | null;
  created_at: DateValue;
  updated_at: DateValue;
}

interface DeliveryAttemptRow {
  attempt_id: string;
  message_id: string;
  attempt_number: number;
  status: string;
  response_code: number | null;
  error_message: string | null;
  attempted_at: DateValue;
  completed_at: DateValue | null;
}

function toIso(value: DateValue): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function mapMessage(row: MessageRow): IntegrationMessage {
  return {
    messageId: row.message_id,
    endpointId: row.endpoint_id,
    organizationId: row.organization_id,
    eventType: row.event_type,
    payload: row.payload,
    status: row.status,
    idempotencyKey: row.idempotency_key,
    attemptCount: row.attempt_count,
    ...(row.next_attempt_at
      ? { nextAttemptAt: toIso(row.next_attempt_at) }
      : {}),
    ...(row.last_error ? { lastError: row.last_error } : {}),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at)
  };
}

function mapAttempt(row: DeliveryAttemptRow): DeliveryAttempt {
  return {
    attemptId: row.attempt_id,
    messageId: row.message_id,
    attemptNumber: row.attempt_number,
    status: row.status as DeliveryAttempt["status"],
    ...(row.response_code !== null
      ? { responseCode: row.response_code }
      : {}),
    ...(row.error_message
      ? { errorMessage: row.error_message }
      : {}),
    attemptedAt: toIso(row.attempted_at),
    ...(row.completed_at
      ? { completedAt: toIso(row.completed_at) }
      : {})
  };
}

export class MessageRepository {
  async create(
    message: IntegrationMessage
  ): Promise<IntegrationMessage> {
    const result = await databasePool.query<MessageRow>(
      `
        INSERT INTO integration_messages (
          message_id,
          endpoint_id,
          organization_id,
          event_type,
          payload,
          status,
          idempotency_key,
          attempt_count,
          next_attempt_at,
          last_error
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (idempotency_key)
        DO NOTHING
        RETURNING *
      `,
      [
        message.messageId,
        message.endpointId,
        message.organizationId,
        message.eventType,
        JSON.stringify(message.payload),
        message.status,
        message.idempotencyKey,
        message.attemptCount,
        message.nextAttemptAt ?? null,
        message.lastError ?? null
      ]
    );

    if (result.rows[0]) {
      return mapMessage(result.rows[0]);
    }

    const existing = await this.findByIdempotencyKey(
      message.idempotencyKey
    );

    if (!existing) {
      throw new Error(
        "Message could not be created or retrieved after an idempotency conflict."
      );
    }

    return existing;
  }

  async findById(
    messageId: string
  ): Promise<IntegrationMessage | null> {
    const result = await databasePool.query<MessageRow>(
      `
        SELECT *
        FROM integration_messages
        WHERE message_id = $1
        LIMIT 1
      `,
      [messageId]
    );

    return result.rows[0] ? mapMessage(result.rows[0]) : null;
  }

  async findByIdempotencyKey(
    idempotencyKey: string
  ): Promise<IntegrationMessage | null> {
    const result = await databasePool.query<MessageRow>(
      `
        SELECT *
        FROM integration_messages
        WHERE idempotency_key = $1
        LIMIT 1
      `,
      [idempotencyKey]
    );

    return result.rows[0] ? mapMessage(result.rows[0]) : null;
  }

  async listPending(
    limit = 50
  ): Promise<IntegrationMessage[]> {
    const safeLimit = Math.min(Math.max(limit, 1), 200);

    const result = await databasePool.query<MessageRow>(
      `
        SELECT *
        FROM integration_messages
        WHERE status IN ('pending', 'retrying')
          AND (
            next_attempt_at IS NULL
            OR next_attempt_at <= NOW()
          )
        ORDER BY created_at ASC
        LIMIT $1
      `,
      [safeLimit]
    );

    return result.rows.map(mapMessage);
  }

  async updateStatus(
    messageId: string,
    status: IntegrationMessageStatus,
    lastError?: string
  ): Promise<IntegrationMessage | null> {
    const result = await databasePool.query<MessageRow>(
      `
        UPDATE integration_messages
        SET
          status = $2,
          last_error = $3,
          updated_at = NOW()
        WHERE message_id = $1
        RETURNING *
      `,
      [messageId, status, lastError ?? null]
    );

    return result.rows[0] ? mapMessage(result.rows[0]) : null;
  }

  async scheduleRetry(
    messageId: string,
    nextAttemptAt: Date,
    errorMessage: string
  ): Promise<IntegrationMessage | null> {
    const result = await databasePool.query<MessageRow>(
      `
        UPDATE integration_messages
        SET
          status = 'retrying',
          attempt_count = attempt_count + 1,
          next_attempt_at = $2,
          last_error = $3,
          updated_at = NOW()
        WHERE message_id = $1
        RETURNING *
      `,
      [messageId, nextAttemptAt, errorMessage]
    );

    return result.rows[0] ? mapMessage(result.rows[0]) : null;
  }

  async recordDeliveryAttempt(
    attempt: DeliveryAttempt
  ): Promise<DeliveryAttempt> {
    const result = await databasePool.query<DeliveryAttemptRow>(
      `
        INSERT INTO integration_delivery_attempts (
          attempt_id,
          message_id,
          attempt_number,
          status,
          response_code,
          error_message,
          attempted_at,
          completed_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *
      `,
      [
        attempt.attemptId,
        attempt.messageId,
        attempt.attemptNumber,
        attempt.status,
        attempt.responseCode ?? null,
        attempt.errorMessage ?? null,
        attempt.attemptedAt,
        attempt.completedAt ?? null
      ]
    );

    return mapAttempt(result.rows[0]);
  }

  async listDeliveryAttempts(
    messageId: string
  ): Promise<DeliveryAttempt[]> {
    const result = await databasePool.query<DeliveryAttemptRow>(
      `
        SELECT *
        FROM integration_delivery_attempts
        WHERE message_id = $1
        ORDER BY attempt_number ASC
      `,
      [messageId]
    );

    return result.rows.map(mapAttempt);
  }
}

export const messageRepository = new MessageRepository();
