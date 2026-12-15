
import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";

import { databasePool } from "../src/config/database.js";
import { consentRepository } from "../src/repositories/consentRepository.js";
import { integrationRepository } from "../src/repositories/integrationRepository.js";
import { messageRepository } from "../src/repositories/messageRepository.js";
import { consentValidationService } from "../src/services/consentValidationService.js";
import { auditVerificationService } from "../src/services/auditVerificationService.js";
import { messageRecoveryService } from "../src/services/messageRecoveryService.js";

describe("BEAST Integration Gateway", () => {
  beforeAll(async () => {
    await databasePool.query("SELECT 1");
  });

  afterAll(async () => {
    vi.restoreAllMocks();
  });

  describe("Database connectivity", () => {
    it("connects to PostgreSQL", async () => {
      const result = await databasePool.query("SELECT 1 AS connected");

      expect(result.rows[0].connected).toBe(1);
    });
  });

  describe("Integration repository", () => {
    it("returns null for an unknown endpoint", async () => {
      const result = await integrationRepository.findById(
        "00000000-0000-4000-8000-000000000001"
      );

      expect(result).toBeNull();
    });

    it("returns an array when listing active endpoints", async () => {
      const result = await integrationRepository.listActive();

      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe("Consent repository", () => {
    it("returns null for an unknown consent record", async () => {
      const result = await consentRepository.findById(
        "00000000-0000-4000-8000-000000000002"
      );

      expect(result).toBeNull();
    });

    it("returns an array for resident consent records", async () => {
      const result = await consentRepository.listForResident(
        "test-resident",
        10,
        0
      );

      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe("Consent validation", () => {
    it("denies requests without active consent", async () => {
      const result = await consentValidationService.authorize({
        residentId: "unknown-resident",
        recipientOrganizationId: "unknown-organization",
        purpose: "housing_assistance",
        dataCategories: ["housing"]
      });

      expect(result.authorized).toBe(false);
      expect(result.reason).toBeTruthy();
    });
  });

  describe("Message repository", () => {
    it("returns null for an unknown message", async () => {
      const result = await messageRepository.findById(
        "00000000-0000-4000-8000-000000000003"
      );

      expect(result).toBeNull();
    });

    it("returns an array of recoverable messages", async () => {
      const result = await messageRepository.findRecoverable(10);

      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe("Message recovery", () => {
    it("returns a structured recovery report", async () => {
      const result = await messageRecoveryService.recover({
        batchSize: 10,
        baseDelayMs: 1000,
        maximumDelayMs: 10000
      });

      expect(result).toHaveProperty("examined");
      expect(result).toHaveProperty("eligible");
      expect(result).toHaveProperty("scheduled");
      expect(result).toHaveProperty("skipped");
      expect(result).toHaveProperty("failures");
      expect(result.examined).toBeGreaterThanOrEqual(0);
    });
  });

  describe("Audit verification", () => {
    it("accepts an empty audit chain as having no detected invalid events", async () => {
      const result = await auditVerificationService.verifyChain(
        "test-empty-chain"
      );

      expect(result.valid).toBe(true);
      expect(result.checkedEvents).toBe(0);
    });
  });
});
