
import pg from "pg";
import { env } from "./env.js";

const { Pool } = pg;

export const databasePool = new Pool({
  connectionString: env.DATABASE_URL,

  min: env.DATABASE_POOL_MIN,
  max: env.DATABASE_POOL_MAX,

  connectionTimeoutMillis:
    env.DATABASE_CONNECTION_TIMEOUT_MS,

  idleTimeoutMillis: 30000,

  allowExitOnIdle: false,

  ssl: env.DATABASE_SSL
    ? {
        rejectUnauthorized: true
      }
    : false,

  application_name: env.APP_NAME
});

databasePool.on("error", (error) => {
  console.error(
    "Unexpected PostgreSQL idle-client error:",
    error.message
  );
});

export async function verifyDatabaseConnection(): Promise<boolean> {
  let client: pg.PoolClient | undefined;

  try {
    client = await databasePool.connect();

    await client.query("SELECT 1 AS database_ready");

    return true;
  } catch (error) {
    console.error("PostgreSQL connection verification failed:", error);
    return false;
  } finally {
    client?.release();
  }
}

export async function getDatabaseStatus(): Promise<{
  connected: boolean;
  checkedAt: string;
}> {
  const connected = await verifyDatabaseConnection();

  return {
    connected,
    checkedAt: new Date().toISOString()
  };
}

export async function closeDatabaseConnection(): Promise<void> {
  await databasePool.end();
}

export async function executeQuery<T extends pg.QueryResultRow>(
  sql: string,
  parameters: unknown[] = []
): Promise<pg.QueryResult<T>> {
  return databasePool.query<T>(sql, parameters);
}
