
import { createHmac, timingSafeEqual } from "node:crypto";
import { databasePool } from "../config/database.js";
import { env } from "../config/env.js";
import type { AuditRecord } from "../types/audit.js";

export interface AuditVerificationResult {
  valid: boolean;
  chainId: string;
  recordsChecked: number;
  failedSequence?: number;
  failureReason?: string;
  verifiedAt: string;
}

interface AuditVerificationRow {
  sequence_number: string;
  event_id: string;
  event_type: string;
  actor_id: string;
  occurred_at: Date | string;
  event_data: AuditRecord;
  previous_hash: string | null;
  event_hash: string;
  hash_algorithm: string;
}

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(",")}]`;
  }

  const object = value as Record<string, unknown>;
  const keys = Object.keys(object).sort();

  return `{${keys
    .map(
      (key) =>
        `${JSON.stringify(key)}:${canonicalize(object[key])}`
    )
    .join(",")}}`;
}

function calculateHash(
  record: AuditVerificationRow,
  previousHash: string | null
): string {
  const payload = {
    sequenceNumber: Number(record.sequence_number),
    eventId: record.event_id,
    eventType: record.event_type,
    actorId: record.actor_id,
    occurredAt:
      record.occurred_at instanceof Date
        ? record.occurred_at.toISOString()
        : new Date(record.occurred_at).toISOString(),
    eventData: record.event_data,
    previousHash
  };

  return createHmac("sha256", env.AUDIT_HMAC_SECRET)
    .update(canonicalize(payload))
    .digest("hex");
}

function hashesEqual(
  expected: string,
  actual: string
): boolean {
  const expectedBuffer = Buffer.from(expected, "hex");
  const actualBuffer = Buffer.from(actual, "hex");

  if (
    expectedBuffer.length === 0 ||
    expectedBuffer.length !== actualBuffer.length
  ) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, actualBuffer);
}

export class AuditVerificationService {
  async verifyChain(
    chainId: string
  ): Promise<AuditVerificationResult> {
    const verifiedAt = new Date().toISOString();

    const result = await databasePool.query<AuditVerificationRow>(
      `
        SELECT
          sequence_number,
          event_id,
          event_type,
          actor_id,
          occurred_at,
          event_data,
          previous_hash,
          event_hash,
          hash_algorithm
        FROM audit_events
        WHERE chain_id = $1
        ORDER BY sequence_number ASC
      `,
      [chainId]
    );

    const records = result.rows;

    if (records.length === 0) {
      return {
        valid: true,
        chainId,
        recordsChecked: 0,
        verifiedAt
      };
    }

    let expectedPreviousHash: string | null = null;

    for (let index = 0; index < records.length; index++) {
      const record = records[index];
      const sequence = Number(record.sequence_number);

      if (sequence !== index + 1) {
        return {
          valid: false,
          chainId,
          recordsChecked: index,
          failedSequence: sequence,
          failureReason: "Audit sequence is not continuous.",
          verifiedAt
        };
      }

      if (record.previous_hash !== expectedPreviousHash) {
        return {
          valid: false,
          chainId,
          recordsChecked: index,
          failedSequence: sequence,
          failureReason: "Previous-hash linkage does not match.",
          verifiedAt
        };
      }

      if (record.hash_algorithm !== "HMAC-SHA256") {
        return {
          valid: false,
          chainId,
          recordsChecked: index,
          failedSequence: sequence,
          failureReason: "Unsupported audit hash algorithm.",
          verifiedAt
        };
      }

      const calculatedHash = calculateHash(
        record,
        expectedPreviousHash
      );

      if (!hashesEqual(calculatedHash, record.event_hash)) {
        return {
          valid: false,
          chainId,
          recordsChecked: index,
          failedSequence: sequence,
          failureReason: "Audit event hash verification failed.",
          verifiedAt
        };
      }

      expectedPreviousHash = record.event_hash;
    }

    return {
      valid: true,
      chainId,
      recordsChecked: records.length,
      verifiedAt
    };
  }
}

export const auditVerificationService =
  new AuditVerificationService();
