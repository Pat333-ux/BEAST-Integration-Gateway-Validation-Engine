
export type AuditActorType =
  | "resident"
  | "agency"
  | "system"
  | "administrator"
  | "service";

export type AuditEventCategory =
  | "authentication"
  | "authorization"
  | "consent"
  | "data_access"
  | "data_exchange"
  | "integration"
  | "configuration"
  | "security"
  | "system";

export type AuditOutcome =
  | "success"
  | "failure"
  | "denied"
  | "pending";

export interface AuditActor {
  actorId: string;
  actorType: AuditActorType;
  organizationId?: string;
  serviceId?: string;
}

export interface AuditEvent {
  eventId: string;

  eventType: string;
  category: AuditEventCategory;

  actor: AuditActor;

  subjectId?: string;
  resourceType?: string;
  resourceId?: string;

  action: string;
  outcome: AuditOutcome;

  timestamp: string;

  requestId?: string;
  correlationId?: string;

  sourceIp?: string;
  userAgent?: string;

  reason?: string;

  metadata?: Record<string, unknown>;
}

export interface AuditRecord extends AuditEvent {
  sequenceNumber: number;

  previousHash: string | null;

  eventHash: string;

  hashAlgorithm: "HMAC-SHA256";

  chainId: string;
}

export interface AuditVerificationResult {
  valid: boolean;

  checkedRecords: number;

  firstInvalidSequence?: number;

  expectedHash?: string;

  actualHash?: string;

  verifiedAt: string;

  chainId: string;
}

export interface AuditQuery {
  actorId?: string;
  subjectId?: string;
  category?: AuditEventCategory;
  outcome?: AuditOutcome;

  startDate?: string;
  endDate?: string;

  limit?: number;
  offset?: number;
}

export interface AuditRetentionPolicy {
  policyId: string;

  retentionDays: number;

  category: AuditEventCategory;

  legalHold: boolean;

  effectiveFrom: string;

  reviewedAt?: string;
}
