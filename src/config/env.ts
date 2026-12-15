
import "dotenv/config";

import { z } from "zod";

const booleanFromString = z
  .enum(["true", "false"])
  .transform((value) => value === "true");

const positiveInteger = z
  .string()
  .regex(/^\d+$/, "Must be a positive integer")
  .transform(Number)
  .refine((value) => Number.isSafeInteger(value) && value > 0);

const nonNegativeInteger = z
  .string()
  .regex(/^\d+$/, "Must be a non-negative integer")
  .transform(Number)
  .refine((value) => Number.isSafeInteger(value));

const environmentSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  APP_NAME: z.string().min(1).default(
    "BEAST-Integration-Gateway-Validation-Engine"
  ),

  APP_VERSION: z.string().min(1).default("1.0.0"),

  HOST: z.string().min(1).default("127.0.0.1"),

  PORT: positiveInteger.default("3100"),

  API_PREFIX: z
    .string()
    .regex(/^\/[a-zA-Z0-9/_-]*$/)
    .default("/api/v1"),

  DATABASE_URL: z.string().url().startsWith("postgresql://"),

  DATABASE_POOL_MIN: nonNegativeInteger.default("2"),

  DATABASE_POOL_MAX: positiveInteger.default("10"),

  DATABASE_SSL: booleanFromString.default("false"),

  DATABASE_CONNECTION_TIMEOUT_MS: positiveInteger.default("5000"),

  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),

  JWT_ISSUER: z.string().min(1),

  JWT_AUDIENCE: z.string().min(1),

  JWT_SECRET: z.string().min(32),

  CORS_ORIGINS: z.string().min(1),

  AUDIT_ENABLED: booleanFromString.default("true"),

  AUDIT_HMAC_SECRET: z.string().min(32),

  AUDIT_CHAIN_ID: z.string().min(1),

  CONSENT_ENFORCEMENT: booleanFromString.default("true"),

  CONSENT_DEFAULT_DENY: booleanFromString.default("true"),

  INTEGRATION_MAX_RETRIES: positiveInteger.default("5"),

  INTEGRATION_RETRY_DELAY_MS: positiveInteger.default("5000"),

  INTEGRATION_REQUEST_TIMEOUT_MS: positiveInteger.default("15000"),

  MESSAGE_BATCH_SIZE: positiveInteger.default("50"),

  MESSAGE_MAX_ATTEMPTS: positiveInteger.default("10"),

  HEALTH_CHECK_ENABLED: booleanFromString.default("true"),

  HEALTH_CHECK_DATABASE: booleanFromString.default("true")
}).superRefine((values, context) => {
  if (values.DATABASE_POOL_MIN > values.DATABASE_POOL_MAX) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["DATABASE_POOL_MIN"],
      message: "Minimum pool size cannot exceed maximum pool size"
    });
  }

  if (
    values.NODE_ENV === "production" &&
    values.HOST === "0.0.0.0"
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["HOST"],
      message: "Public network binding requires an explicit deployment review"
    });
  }
});

const parsed = environmentSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(
    "Invalid BEAST validation engine configuration:",
    parsed.error.flatten().fieldErrors
  );

  throw new Error("Application configuration validation failed");
}

export const env = Object.freeze(parsed.data);

export type Environment = typeof env;
