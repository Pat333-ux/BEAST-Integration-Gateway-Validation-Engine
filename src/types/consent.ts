
export type ConsentStatus =
  | "pending"
  | "granted"
  | "denied"
  | "revoked"
  | "expired";

export type ConsentPurpose =
  | "benefits_coordination"
  | "healthcare_referral"
  | "housing_assistance"
  | "workforce_services"
  | "resident_support"
  | "case_coordination"
  | "other";

export type ConsentDataCategory =
  | "identity"
  | "contact"
  | "benefits"
  | "healthcare"
  | "housing"
  | "employment"
  | "financial"
  | "case_status";

export type ConsentActorType =
  | "resident"
  | "legal_representative"
  | "authorized_agent";

export interface ConsentGrant {
  consentId: string;

  residentId: string;

  recipientOrganizationId: string;

  purpose: ConsentPurpose;

  dataCategories: ConsentDataCategory[];

  status: ConsentStatus;

  grantedBy: string;

  grantorType: ConsentActorType;

  grantedAt: string;

  effectiveAt: string;

  expiresAt?: string;

  revokedAt?: string;

  revokedBy?: string;

  consentVersion: string;

  noticeVersion: string;

  evidenceReference?: string;

  createdAt: string;

  updatedAt: string;
}

export interface ConsentAuthorizationRequest {
  residentId: string;

  recipientOrganizationId: string;

  purpose: ConsentPurpose;

  requestedDataCategories: ConsentDataCategory[];

  requestedAt: string;
}

export interface ConsentAuthorizationResult {
  authorized: boolean;

  consentId?: string;

  residentId: string;

  recipientOrganizationId: string;

  purpose: ConsentPurpose;

  authorizedCategories: ConsentDataCategory[];

  deniedCategories: ConsentDataCategory[];

  reason:
    | "valid_consent"
    | "consent_missing"
    | "consent_revoked"
    | "consent_expired"
    | "purpose_mismatch"
    | "recipient_mismatch"
    | "category_not_authorized"
    | "invalid_request";

  evaluatedAt: string;
}

export interface ConsentRevocation {
  consentId: string;

  revokedBy: string;

  revokedAt: string;

  reason?: string;

  auditEventId: string;
}

export interface ConsentHistoryEntry {
  consentId: string;

  previousStatus?: ConsentStatus;

  newStatus: ConsentStatus;

  changedBy: string;

  changedAt: string;

  reason?: string;

  auditEventId: string;
}
