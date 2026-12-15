
-- =========================================================
-- BEAST INTEGRATION GATEWAY VALIDATION ENGINE
-- Migration: 001_initial_schema.sql
-- Purpose: Initial PostgreSQL persistence architecture
-- =========================================================

BEGIN;

-- UUID generation
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =========================================================
-- 1. AGENCY INTEGRATIONS
-- =========================================================

CREATE TABLE IF NOT EXISTS integration_endpoints (
    integration_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id VARCHAR(128) NOT NULL,
    name VARCHAR(255) NOT NULL,

    protocol VARCHAR(32) NOT NULL CHECK (
        protocol IN (
            'REST',
            'WEBHOOK',
            'SFTP',
            'FHIR',
            'HL7',
            'CUSTOM'
        )
    ),

    base_url TEXT,

    status VARCHAR(32) NOT NULL DEFAULT 'registered'
        CHECK (
            status IN (
                'registered',
                'pending_approval',
                'approved',
                'active',
                'suspended',
                'disabled',
                'failed'
            )
        ),

    approved_at TIMESTAMPTZ,
    last_connected_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_integrations_organization
    ON integration_endpoints (organization_id);

CREATE INDEX IF NOT EXISTS idx_integrations_status
    ON integration_endpoints (status);


-- =========================================================
-- 2. RESIDENT CONSENT
-- =========================================================

CREATE TABLE IF NOT EXISTS consent_grants (
    consent_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    resident_id VARCHAR(128) NOT NULL,

    recipient_organization_id VARCHAR(128) NOT NULL,

    purpose VARCHAR(64) NOT NULL,

    data_categories TEXT[] NOT NULL DEFAULT '{}',

    status VARCHAR(32) NOT NULL DEFAULT 'pending'
        CHECK (
            status IN (
                'pending',
                'granted',
                'denied',
                'revoked',
                'expired'
            )
        ),

    granted_by VARCHAR(128) NOT NULL,

    grantor_type VARCHAR(32) NOT NULL
        CHECK (
            grantor_type IN (
                'resident',
                'legal_representative',
                'authorized_agent'
            )
        ),

    granted_at TIMESTAMPTZ,
    effective_at TIMESTAMPTZ NOT NULL,

    expires_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    revoked_by VARCHAR(128),

    consent_version VARCHAR(64) NOT NULL,
    notice_version VARCHAR(64) NOT NULL,

    evidence_reference TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (
        expires_at IS NULL OR expires_at > effective_at
    ),

    CHECK (
        status <> 'revoked' OR revoked_at IS NOT NULL
    )
);

CREATE INDEX IF NOT EXISTS idx_consent_resident
    ON consent_grants (resident_id);

CREATE INDEX IF NOT EXISTS idx_consent_recipient
    ON consent_grants (recipient_organization_id);

CREATE INDEX IF NOT EXISTS idx_consent_status
    ON consent_grants (status);

CREATE INDEX IF NOT EXISTS idx_consent_expiration
    ON consent_grants (expires_at)
    WHERE status = 'granted';


-- =========================================================
-- 3. AUDIT EVENT RECORDS
-- =========================================================

CREATE TABLE IF NOT EXISTS audit_events (
    sequence_number BIGINT GENERATED ALWAYS AS IDENTITY,

    event_id UUID NOT NULL DEFAULT gen_random_uuid(),

    chain_id VARCHAR(128) NOT NULL,

    event_type VARCHAR(128) NOT NULL,
    category VARCHAR(64) NOT NULL,

    actor JSONB NOT NULL,

    subject_id VARCHAR(128),

    resource_type VARCHAR(128),
    resource_id VARCHAR(128),

    action VARCHAR(128) NOT NULL,

    outcome VARCHAR(32) NOT NULL
        CHECK (
            outcome IN (
                'success',
                'failure',
                'denied',
                'pending'
            )
        ),

    event_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    request_id VARCHAR(128),
    correlation_id VARCHAR(128),

    reason TEXT,

    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,

    previous_hash VARCHAR(128),

    event_hash VARCHAR(128) NOT NULL,

    hash_algorithm VARCHAR(32) NOT NULL DEFAULT 'HMAC-SHA256',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (chain_id, sequence_number),

    UNIQUE (event_id),

    UNIQUE (chain_id, event_hash),

    CHECK (
        previous_hash IS NULL OR
        previous_hash ~ '^[a-fA-F0-9]+$'
    )
);

CREATE INDEX IF NOT EXISTS idx_audit_event_id
    ON audit_events (event_id);

CREATE INDEX IF NOT EXISTS idx_audit_actor
    ON audit_events ((actor ->> 'actorId'));

CREATE INDEX IF NOT EXISTS idx_audit_subject
    ON audit_events (subject_id);

CREATE INDEX IF NOT EXISTS idx_audit_category
    ON audit_events (category);

CREATE INDEX IF NOT EXISTS idx_audit_timestamp
    ON audit_events (event_timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_audit_correlation
    ON audit_events (correlation_id);


-- =========================================================
-- 4. INTEGRATION MESSAGES
-- =========================================================

CREATE TABLE IF NOT EXISTS integration_messages (
    message_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    correlation_id VARCHAR(128) NOT NULL,

    source_organization_id VARCHAR(128) NOT NULL,

    destination_organization_id VARCHAR(128) NOT NULL,

    message_type VARCHAR(128) NOT NULL,

    payload_reference TEXT NOT NULL,

    priority VARCHAR(16) NOT NULL DEFAULT 'normal'
        CHECK (
            priority IN (
                'low',
                'normal',
                'high',
                'critical'
            )
        ),

    status VARCHAR(32) NOT NULL DEFAULT 'queued'
        CHECK (
            status IN (
                'queued',
                'processing',
                'delivered',
                'failed',
                'retry_scheduled',
                'dead_letter'
            )
        ),

    attempt_count INTEGER NOT NULL DEFAULT 0
        CHECK (attempt_count >= 0),

    maximum_attempts INTEGER NOT NULL DEFAULT 10
        CHECK (maximum_attempts > 0),

    next_attempt_at TIMESTAMPTZ,
    last_attempt_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,

    failure_code VARCHAR(128),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_status
    ON integration_messages (status);

CREATE INDEX IF NOT EXISTS idx_messages_correlation
    ON integration_messages (correlation_id);

CREATE INDEX IF NOT EXISTS idx_messages_retry
    ON integration_messages (next_attempt_at)
    WHERE status = 'retry_scheduled';

CREATE INDEX IF NOT EXISTS idx_messages_created
    ON integration_messages (created_at DESC);


-- =========================================================
-- 5. MESSAGE DELIVERY ATTEMPTS
-- =========================================================

CREATE TABLE IF NOT EXISTS integration_delivery_attempts (
    attempt_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    message_id UUID NOT NULL
        REFERENCES integration_messages(message_id)
        ON DELETE RESTRICT,

    attempt_number INTEGER NOT NULL
        CHECK (attempt_number > 0),

    attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    completed_at TIMESTAMPTZ,

    outcome VARCHAR(16) NOT NULL
        CHECK (outcome IN ('success', 'failure')),

    response_code INTEGER,

    failure_reason TEXT,

    UNIQUE (message_id, attempt_number)
);

CREATE INDEX IF NOT EXISTS idx_delivery_attempts_message
    ON integration_delivery_attempts (message_id);

CREATE INDEX IF NOT EXISTS idx_delivery_attempts_time
    ON integration_delivery_attempts (attempted_at DESC);


-- =========================================================
-- 6. UPDATE TIMESTAMP TRIGGER
-- =========================================================

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_integrations_updated
    ON integration_endpoints;

CREATE TRIGGER trg_integrations_updated
BEFORE UPDATE ON integration_endpoints
FOR EACH ROW
EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS trg_consent_updated
    ON consent_grants;

CREATE TRIGGER trg_consent_updated
BEFORE UPDATE ON consent_grants
FOR EACH ROW
EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS trg_messages_updated
    ON integration_messages;

CREATE TRIGGER trg_messages_updated
BEFORE UPDATE ON integration_messages
FOR EACH ROW
EXECUTE FUNCTION update_updated_at();


-- =========================================================
-- 7. MIGRATION TRACKING
-- =========================================================

CREATE TABLE IF NOT EXISTS schema_migrations (
    migration_id VARCHAR(255) PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    description TEXT
);

INSERT INTO schema_migrations (
    migration_id,
    description
)
VALUES (
    '001_initial_schema',
    'Initial BEAST validation engine persistence schema'
)
ON CONFLICT (migration_id) DO NOTHING;

COMMIT;
