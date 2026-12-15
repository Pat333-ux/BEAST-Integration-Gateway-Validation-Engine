
import type {
  AuditRecord,
  AuditEventCategory,
  AuditOutcome
} from "./audit.js";

import type {
  ConsentGrant,
  ConsentStatus
} from "./consent.js";

import type {
  IntegrationEndpoint,
  IntegrationMessage,
  MessageStatus
} from "./integration.js";

export interface DatabaseRecord {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuditDatabaseRecord extends DatabaseRecord {
  eventId: string;
  sequenceNumber: number;
  chainId: string;
  category: AuditEventCategory;
  outcome: AuditOutcome;
  eventHash: string;
  previousHash: string | null;
  eventData: AuditRecord;
}

export interface ConsentDatabaseRecord extends DatabaseRecord {
  consentId: string;
  residentId: string;
  recipientOrganizationId: string;
  status: ConsentStatus;
  consentData: ConsentGrant;
}

export interface IntegrationDatabaseRecord extends DatabaseRecord {
  integrationId: string;
  organizationId: string;
  status: string;
  integrationData: IntegrationEndpoint;
}

export interface MessageDatabaseRecord extends DatabaseRecord {
  messageId: string;
  correlationId: string;
  status: MessageStatus;
  attemptCount: number;
  messageData: IntegrationMessage;
}

export interface DatabaseHealthRecord {
  connected: boolean;
  databaseName?: string;
  serverTime?: Date;
  checkedAt: Date;
  errorCode?: string;
}

export interface PaginationOptions {
  limit: number;
  offset: number;
}

export interface PaginatedResult<T> {
  records: T[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface TransactionContext {
  transactionId: string;
  startedAt: Date;
}

export interface PersistenceResult<T> {
  success: boolean;
  record?: T;
  errorCode?: string;
  errorMessage?: string;
}
