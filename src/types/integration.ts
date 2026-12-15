
export type IntegrationStatus =
  | "registered"
  | "pending_approval"
  | "approved"
  | "active"
  | "suspended"
  | "disabled"
  | "failed";

export type IntegrationProtocol =
  | "REST"
  | "WEBHOOK"
  | "SFTP"
  | "FHIR"
  | "HL7"
  | "CUSTOM";

export type MessageStatus =
  | "queued"
  | "processing"
  | "delivered"
  | "failed"
  | "retry_scheduled"
  | "dead_letter";

export type MessagePriority =
  | "low"
  | "normal"
  | "high"
  | "critical";

export interface IntegrationEndpoint {
  endpointId: string;

  organizationId: string;

  name: string;

  protocol: IntegrationProtocol;

  baseUrl?: string;

  status: IntegrationStatus;

  approvedAt?: string;

  lastConnectedAt?: string;

  createdAt: string;

  updatedAt: string;
}

export interface IntegrationCredentialReference {
  credentialId: string;

  organizationId: string;

  secretManagerReference: string;

  issuedAt: string;

  expiresAt?: string;

  revokedAt?: string;
}

export interface IntegrationMessage {
  messageId: string;

  correlationId: string;

  sourceOrganizationId: string;

  destinationOrganizationId: string;

  messageType: string;

  payloadReference: string;

  priority: MessagePriority;

  status: MessageStatus;

  attemptCount: number;

  maximumAttempts: number;

  nextAttemptAt?: string;

  lastAttemptAt?: string;

  deliveredAt?: string;

  failureCode?: string;

  createdAt: string;

  updatedAt: string;
}

export interface IntegrationDeliveryAttempt {
  attemptId: string;

  messageId: string;

  attemptNumber: number;

  attemptedAt: string;

  completedAt?: string;

  outcome: "success" | "failure";

  responseCode?: number;

  failureReason?: string;
}

export interface IntegrationHealth {
  organizationId: string;

  endpointId: string;

  status: "healthy" | "degraded" | "unavailable";

  lastSuccessfulConnection?: string;

  lastFailedConnection?: string;

  consecutiveFailures: number;

  checkedAt: string;
}

export interface IntegrationRegistrationRequest {
  organizationId: string;

  name: string;

  protocol: IntegrationProtocol;

  baseUrl?: string;

  requestedCapabilities: string[];
}

export interface IntegrationRegistrationResult {
  integrationId: string;

  status: IntegrationStatus;

  approved: boolean;

  createdAt: string;
}
