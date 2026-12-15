
import { databasePool } from "../config/database.js";
import type {
  ConsentGrant,
  ConsentPurpose,
  ConsentStatus
} from "../types/consent.js";

type DateValue = Date | string;

interface ConsentRow {
  consent_id: string;
  resident_id: string;
  recipient_organization_id: string;
  purpose: ConsentPurpose;
  data_categories: string[];
  status: ConsentStatus;
  granted_by: string | null;
  grantor_type: ConsentGrant["grantorType"];
  granted_at: DateValue | null;
  effective_at: DateValue;
  expires_at: DateValue | null;
  revoked_at: DateValue | null;
  revoked_by: string | null;
  consent_version: string;
  notice_version: string;
  evidence_reference: string | null;
  created_at: DateValue;
  updated_at: DateValue;
}

function toIso(value: DateValue): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function mapConsentRow(row: ConsentRow): ConsentGrant {
  return {
    consentId: row.consent_id,
    residentId: row.resident_id,
    recipientOrganizationId: row.recipient_organization_id,
    purpose: row.purpose,
    dataCategories: row.data_categories,
    status: row.status,
    grantedBy: row.granted_by ?? "",
    grantorType: row.grantor_type,
    grantedAt: row.granted_at ? toIso(row.granted_at) : "",
    effectiveAt: toIso(row.effective_at),
    ...(row.expires_at
      ? { expiresAt: toIso(row.expires_at) }
      : {}),
    ...(row.revoked_at
      ? { revokedAt: toIso(row.revoked_at) }
      : {}),
    ...(row.revoked_by ? { revokedBy: row.revoked_by } : {}),
    consentVersion: row.consent_version,
    noticeVersion: row.notice_version,
    ...(row.evidence_reference
      ? { evidenceReference: row.evidence_reference }
      : {}),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at)
  };
}

export class ConsentRepository {
  async create(consent: ConsentGrant): Promise<ConsentGrant> {
    const query = `
      INSERT INTO consent_grants (
        consent_id,
        resident_id,
        recipient_organization_id,
        purpose,
        data_categories,
        status,
        granted_by,
        grantor_type,
        granted_at,
        effective_at,
        expires_at,
        revoked_at,
        revoked_by,
        consent_version,
        notice_version,
        evidence_reference
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, $13, $14, $15, $16
      )
      RETURNING *
    `;

    const values = [
      consent.consentId,
      consent.residentId,
      consent.recipientOrganizationId,
      consent.purpose,
      consent.dataCategories,
      consent.status,
      consent.grantedBy || null,
      consent.grantorType,
      consent.grantedAt || null,
      consent.effectiveAt,
      consent.expiresAt ?? null,
      consent.revokedAt ?? null,
      consent.revokedBy ?? null,
      consent.consentVersion,
      consent.noticeVersion,
      consent.evidenceReference ?? null
    ];

    const result = await databasePool.query<ConsentRow>(
      query,
      values
    );

    return mapConsentRow(result.rows[0]);
  }

  async findById(
    consentId: string
  ): Promise<ConsentGrant | null> {
    const result = await databasePool.query<ConsentRow>(
      `
        SELECT *
        FROM consent_grants
        WHERE consent_id = $1
        LIMIT 1
      `,
      [consentId]
    );

    return result.rows[0]
      ? mapConsentRow(result.rows[0])
      : null;
  }

  async findActiveForResident(
    residentId: string,
    recipientOrganizationId: string,
    purpose: ConsentPurpose,
    at: Date = new Date()
  ): Promise<ConsentGrant[]> {
    const result = await databasePool.query<ConsentRow>(
      `
        SELECT *
        FROM consent_grants
        WHERE resident_id = $1
          AND recipient_organization_id = $2
          AND purpose = $3
          AND status = 'granted'
          AND effective_at <= $4
          AND (expires_at IS NULL OR expires_at > $4)
          AND revoked_at IS NULL
        ORDER BY granted_at DESC NULLS LAST
      `,
      [residentId, recipientOrganizationId, purpose, at]
    );

    return result.rows.map(mapConsentRow);
  }

  async listForResident(
    residentId: string,
    limit = 50,
    offset = 0
  ): Promise<ConsentGrant[]> {
    const safeLimit = Math.min(Math.max(limit, 1), 200);
    const safeOffset = Math.max(offset, 0);

    const result = await databasePool.query<ConsentRow>(
      `
        SELECT *
        FROM consent_grants
        WHERE resident_id = $1
        ORDER BY created_at DESC
        LIMIT $2 OFFSET $3
      `,
      [residentId, safeLimit, safeOffset]
    );

    return result.rows.map(mapConsentRow);
  }

  async revoke(
    consentId: string,
    actorId: string
  ): Promise<ConsentGrant | null> {
    const result = await databasePool.query<ConsentRow>(
      `
        UPDATE consent_grants
        SET
          status = 'revoked',
          revoked_at = NOW(),
          revoked_by = $2,
          updated_at = NOW()
        WHERE consent_id = $1
          AND status = 'granted'
          AND revoked_at IS NULL
        RETURNING *
      `,
      [consentId, actorId]
    );

    return result.rows[0]
      ? mapConsentRow(result.rows[0])
      : null;
  }

  async updateStatus(
    consentId: string,
    status: ConsentStatus
  ): Promise<ConsentGrant | null> {
    const result = await databasePool.query<ConsentRow>(
      `
        UPDATE consent_grants
        SET
          status = $2,
          updated_at = NOW()
        WHERE consent_id = $1
        RETURNING *
      `,
      [consentId, status]
    );

    return result.rows[0]
      ? mapConsentRow(result.rows[0])
      : null;
  }
}

export const consentRepository = new ConsentRepository();
