import { Pool, type PoolClient, type QueryResultRow } from "pg";

const globalForPg = globalThis as unknown as {
    __pgPool?: Pool;
};

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
    throw new Error("Missing DATABASE_URL environment variable");
}

const pool =
    globalForPg.__pgPool ??
    new Pool({
        connectionString,
        max: Number(process.env.PG_POOL_MAX || 10),
        idleTimeoutMillis: 30_000,
    });

if (process.env.NODE_ENV !== "production") {
    globalForPg.__pgPool = pool;
}

export async function dbQuery<T extends QueryResultRow>(
    text: string,
    params: unknown[] = [],
    client?: PoolClient
): Promise<T[]> {
    const runner = client ?? pool;
    const result = await runner.query<T>(text, params);
    return result.rows;
}

export async function dbOne<T extends QueryResultRow>(
    text: string,
    params: unknown[] = [],
    client?: PoolClient
): Promise<T | null> {
    const rows = await dbQuery<T>(text, params, client);
    return rows[0] ?? null;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const result = await fn(client);
        await client.query("COMMIT");
        return result;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

export function toNumber(value: unknown): number {
    if (typeof value === "number") return value;
    if (typeof value === "string") return Number(value);
    return 0;
}

export async function closePool(): Promise<void> {
    await pool.end();
}

export default pool;
