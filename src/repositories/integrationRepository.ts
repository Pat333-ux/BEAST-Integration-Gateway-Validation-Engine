
import { databasePool } from "../config/database.js";
import type {
  IntegrationEndpoint,
  IntegrationStatus
} from "../types/integration.js";

type DateValue = Date | string;

interface IntegrationEndpointRow {
  endpoint_id: string;
  organization_id: string;
  name: string;
  base_url: string;
  status: IntegrationStatus;
  authentication_type: IntegrationEndpoint["authenticationType"];
  secret_reference: string | null;
  allowed_events: string[];
  created_at: DateValue;
  updated_at: DateValue;
}

function toIso(value: DateValue): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function mapEndpoint(
  row: IntegrationEndpointRow
): IntegrationEndpoint {
  return {
    endpointId: row.endpoint_id,
    organizationId: row.organization_id,
    name: row.name,
    baseUrl: row.base_url,
    status: row.status,
    authenticationType: row.authentication_type,
    ...(row.secret_reference
      ? { secretReference: row.secret_reference }
      : {}),
    allowedEvents: row.allowed_events,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at)
  };
}

export class IntegrationRepository {
  async create(
    endpoint: IntegrationEndpoint
  ): Promise<IntegrationEndpoint> {
    const result = await databasePool.query<IntegrationEndpointRow>(
      `
        INSERT INTO integration_endpoints (
          endpoint_id,
          organization_id,
          name,
          base_url,
          status,
          authentication_type,
          secret_reference,
          allowed_events
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *
      `,
      [
        endpoint.endpointId,
        endpoint.organizationId,
        endpoint.name,
        endpoint.baseUrl,
        endpoint.status,
        endpoint.authenticationType,
        endpoint.secretReference ?? null,
        endpoint.allowedEvents
      ]
    );

    return mapEndpoint(result.rows[0]);
  }

  async findById(
    endpointId: string
  ): Promise<IntegrationEndpoint | null> {
    const result = await databasePool.query<IntegrationEndpointRow>(
      `
        SELECT *
        FROM integration_endpoints
        WHERE endpoint_id = $1
        LIMIT 1
      `,
      [endpointId]
    );

    return result.rows[0] ? mapEndpoint(result.rows[0]) : null;
  }

  async findByOrganization(
    organizationId: string
  ): Promise<IntegrationEndpoint[]> {
    const result = await databasePool.query<IntegrationEndpointRow>(
      `
        SELECT *
        FROM integration_endpoints
        WHERE organization_id = $1
        ORDER BY created_at DESC
      `,
      [organizationId]
    );

    return result.rows.map(mapEndpoint);
  }

  async listActive(): Promise<IntegrationEndpoint[]> {
    const result = await databasePool.query<IntegrationEndpointRow>(
      `
        SELECT *
        FROM integration_endpoints
        WHERE status = 'active'
        ORDER BY organization_id, name
      `
    );

    return result.rows.map(mapEndpoint);
  }

  async update(
    endpointId: string,
    changes: Partial<
      Pick<
        IntegrationEndpoint,
        | "name"
        | "baseUrl"
        | "authenticationType"
        | "secretReference"
        | "allowedEvents"
      >
    >
  ): Promise<IntegrationEndpoint | null> {
    const columnMap = {
      name: "name",
      baseUrl: "base_url",
      authenticationType: "authentication_type",
      secretReference: "secret_reference",
      allowedEvents: "allowed_events"
    } as const;

    const assignments: string[] = [];
    const values: unknown[] = [endpointId];

    for (const [key, column] of Object.entries(columnMap)) {
      const value = changes[key as keyof typeof columnMap];

      if (value !== undefined) {
        values.push(value);
        assignments.push(`${column} = $${values.length}`);
      }
    }

    if (assignments.length === 0) {
      return this.findById(endpointId);
    }

    assignments.push("updated_at = NOW()");

    const result = await databasePool.query<IntegrationEndpointRow>(
      `
        UPDATE integration_endpoints
        SET ${assignments.join(", ")}
        WHERE endpoint_id = $1
        RETURNING *
      `,
      values
    );

    return result.rows[0] ? mapEndpoint(result.rows[0]) : null;
  }

  async setStatus(
    endpointId: string,
    status: IntegrationStatus
  ): Promise<IntegrationEndpoint | null> {
    const result = await databasePool.query<IntegrationEndpointRow>(
      `
        UPDATE integration_endpoints
        SET status = $2, updated_at = NOW()
        WHERE endpoint_id = $1
        RETURNING *
      `,
      [endpointId, status]
    );

    return result.rows[0] ? mapEndpoint(result.rows[0]) : null;
  }

  async delete(
    endpointId: string
  ): Promise<boolean> {
    const result = await databasePool.query(
      `
        DELETE FROM integration_endpoints
        WHERE endpoint_id = $1
      `,
      [endpointId]
    );

    return (result.rowCount ?? 0) > 0;
  }
}

export const integrationRepository =
  new IntegrationRepository();
