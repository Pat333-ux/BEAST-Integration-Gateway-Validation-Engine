
import { databasePool } from "../config/database.js";
import type {
  AuditRecord,
  AuditEventCategory,
  AuditOutcome
} from "../types/audit.js";

export interface AuditInsertInput {
  chainId: string;
  event: AuditRecord;
}

export interface AuditSearchFilters {
  chainId?: string;
  actorId?: string;
  subjectId?: string;
  category?: AuditEventCategory;
  outcome?: AuditOutcome;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
}

interface AuditRow {
  sequence_number: string;
  event_id: string;
  chain_id: string;
  category: string;
  outcome: string;
  event_hash: string;
  previous_hash: string | null;
  event_data: AuditRecord;
}

function mapAuditRow(row: AuditRow): AuditRecord {
  return {
    ...row.event_data,
    sequenceNumber: Number(row.sequence_number),
    chainId: row.chain_id,
    eventHash: row.event_hash,
    previousHash: row.previous_hash,
    hashAlgorithm: "HMAC-SHA256"
  };
}

export class AuditRepository {
  async insert(
    input: AuditInsertInput
  ): Promise<AuditRecord> {
    const { chainId, event } = input;

    const client = await databasePool.connect();

    try {
      await client.query("BEGIN");

      const result = await client.query<AuditRow>(
        `
        INSERT INTO audit_events (
          chain_id,
          event_type,
          category,
          actor,
          subject_id,
          resource_type,
          resource_id,
          action,
          outcome,
          event_timestamp,
          request_id,
          correlation_id,
          reason,
          metadata,
          previous_hash,
          event_hash,
          hash_algorithm
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8,
          $9, $10, $11, $12, $13, $14, $15,
          $16, $17
        )
        RETURNING *
        `,
        [
          chainId,
          event.eventType,
          event.category,
          JSON.stringify(event.actor),
          event.subjectId ?? null,
          event.resourceType ?? null,
          event.resourceId ?? null,
          event.action,
          event.outcome,
          event.timestamp,
          event.requestId ?? null,
          event.correlationId ?? null,
          event.reason ?? null,
          JSON.stringify(event.metadata ?? {}),
          event.previousHash,
          event.eventHash,
          event.hashAlgorithm
        ]
      );

      await client.query("COMMIT");

      const row = result.rows[0];

      if (!row) {
        throw new Error("Audit record insertion returned no record");
      }

      return {
        ...event,
        sequenceNumber: Number(row.sequence_number),
        chainId: row.chain_id,
        eventHash: row.event_hash,
        previousHash: row.previous_hash,
        hashAlgorithm: "HMAC-SHA256"
      };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async findByEventId(
    eventId: string
  ): Promise<AuditRecord | null> {
    const result = await databasePool.query<AuditRow>(
      `
      SELECT
        sequence_number,
        event_id,
        chain_id,
        category,
        outcome,
        event_hash,
        previous_hash,
        jsonb_build_object(
          'eventId', event_id,
          'eventType', event_type,
          'category', category,
          'actor', actor,
          'subjectId', subject_id,
          'resourceType', resource_type,
          'resourceId', resource_id,
          'action', action,
          'outcome', outcome,
          'timestamp', event_timestamp,
          'requestId', request_id,
          'correlationId', correlation_id,
          'reason', reason,
          'metadata', metadata
        ) AS event_data
      FROM audit_events
      WHERE event_id = $1
      LIMIT 1
      `,
      [eventId]
    );

    const row = result.rows[0];

    return row ? mapAuditRow(row) : null;
  }

  async findByChain(
    chainId: string,
    limit = 100
  ): Promise<AuditRecord[]> {
    const result = await databasePool.query<AuditRow>(
      `
      SELECT
        sequence_number,
        event_id,
        chain_id,
        category,
        outcome,
        event_hash,
        previous_hash,
        jsonb_build_object(
          'eventId', event_id,
          'eventType', event_type,
          'category', category,
          'actor', actor,
          'subjectId', subject_id,
          'resourceType', resource_type,
          'resourceId', resource_id,
          'action', action,
          'outcome', outcome,
          'timestamp', event_timestamp,
          'requestId', request_id,
          'correlationId', correlation_id,
          'reason', reason,
          'metadata', metadata
        ) AS event_data
      FROM audit_events
      WHERE chain_id = $1
      ORDER BY sequence_number ASC
      LIMIT $2
      `,
      [chainId, Math.min(Math.max(limit, 1), 1000)]
    );

    return result.rows.map(mapAuditRow);
  }

  async search(
    filters: AuditSearchFilters
  ): Promise<AuditRecord[]> {
    const conditions: string[] = [];
    const parameters: unknown[] = [];

    const addCondition = (sql: string, value: unknown) => {
      parameters.push(value);
      conditions.push(
        sql.replace("?", `$${parameters.length}`)
      );
    };

    if (filters.chainId) {
      addCondition("chain_id = ?", filters.chainId);
    }

    if (filters.actorId) {
      addCondition("actor ->> 'actorId' = ?", filters.actorId);
    }

    if (filters.subjectId) {
      addCondition("subject_id = ?", filters.subjectId);
    }

    if (filters.category) {
      addCondition("category = ?", filters.category);
    }

    if (filters.outcome) {
      addCondition("outcome = ?", filters.outcome);
    }

    if (filters.startDate) {
      addCondition("event_timestamp >= ?", filters.startDate);
    }

    if (filters.endDate) {
      addCondition("event_timestamp <= ?", filters.endDate);
    }

    const limit = Math.min(
      Math.max(filters.limit ?? 100, 1),
      1000
    );

    const offset = Math.max(filters.offset ?? 0, 0);

    parameters.push(limit);
    const limitParameter = `$${parameters.length}`;

    parameters.push(offset);
    const offsetParameter = `$${parameters.length}`;

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const result = await databasePool.query<AuditRow>(
      `
      SELECT
        sequence_number,
        event_id,
        chain_id,
        category,
        outcome,
        event_hash,
        previous_hash,
        jsonb_build_object(
          'eventId', event_id,
          'eventType', event_type,
          'category', category,
          'actor', actor,
          'subjectId', subject_id,
          'resourceType', resource_type,
          'resourceId', resource_id,
          'action', action,
          'outcome', outcome,
          'timestamp', event_timestamp,
          'requestId', request_id,
          'correlationId', correlation_id,
          'reason', reason,
          'metadata', metadata
        ) AS event_data
      FROM audit_events
      ${whereClause}
      ORDER BY sequence_number DESC
      LIMIT ${limitParameter}
      OFFSET ${offsetParameter}
      `,
      parameters
    );

    return result.rows.map(mapAuditRow);
  }
}

export const auditRepository = new AuditRepository();
