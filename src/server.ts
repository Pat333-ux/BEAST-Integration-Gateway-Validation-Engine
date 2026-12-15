
import express, {
  type Request,
  type Response,
  type NextFunction
} from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";

import { env } from "./config/env.js";
import {
  verifyDatabaseConnection,
  getDatabaseStatus,
  closeDatabaseConnection
} from "./config/database.js";

import { auditVerificationService } from "./services/auditVerificationService.js";

const app = express();

app.disable("x-powered-by");

app.use(helmet());

app.use(
  cors({
    origin: env.CORS_ORIGINS.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Request-ID",
      "Idempotency-Key"
    ]
  })
);

app.use(express.json({ limit: "1mb" }));

app.use(
  pinoHttp({
    redact: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.body",
      "res.headers.set-cookie"
    ]
  })
);

app.get("/health", async (_req: Request, res: Response) => {
  try {
    await verifyDatabaseConnection();

    res.status(200).json({
      status: "healthy",
      service: "BEAST Integration Gateway",
      timestamp: new Date().toISOString(),
      database: "connected"
    });
  } catch {
    res.status(503).json({
      status: "unhealthy",
      service: "BEAST Integration Gateway",
      timestamp: new Date().toISOString(),
      database: "unavailable"
    });
  }
});

app.get(
  "/api/v1/health",
  async (_req: Request, res: Response) => {
    const database = await getDatabaseStatus();

    const healthy = database.connected;

    res.status(healthy ? 200 : 503).json({
      status: healthy ? "healthy" : "degraded",
      version: "1.0.0",
      service: "BEAST Integration Gateway",
      timestamp: new Date().toISOString(),
      components: {
        database
      }
    });
  }
);

app.get(
  "/api/v1/audit/:chainId/verify",
  async (req: Request, res: Response) => {
    try {
      const chainId = req.params.chainId;

      if (!chainId || chainId.length > 128) {
        res.status(400).json({
          error: "A valid audit chain ID is required."
        });
        return;
      }

      const result =
        await auditVerificationService.verifyChain(chainId);

      res.status(result.valid ? 200 : 409).json(result);
    } catch {
      res.status(500).json({
        error: "Audit verification could not be completed."
      });
    }
  }
);

app.use(
  (
    error: unknown,
    _req: Request,
    res: Response,
    _next: NextFunction
  ) => {
    const message =
      error instanceof Error
        ? error.message
        : "Unexpected server error.";

    res.status(500).json({
      error: "Internal server error",
      message:
        env.NODE_ENV === "development"
          ? message
          : undefined
    });
  }
);

let server: ReturnType<typeof app.listen> | undefined;

export async function startServer(): Promise<void> {
  if (server) {
    return;
  }

  await verifyDatabaseConnection();

  server = app.listen(env.PORT, () => {
    console.info(
      `BEAST Integration Gateway listening on port ${env.PORT}`
    );
  });
}

export async function stopServer(): Promise<void> {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server?.close((error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });

    server = undefined;
  }

  await closeDatabaseConnection();
}

export default app;
