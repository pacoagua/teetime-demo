import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// Reuse one connection pool across hot reloads in development.
const globalForDb = globalThis as unknown as { pgClient?: postgres.Sql };

// DATABASE_URL locally and from the Neon integration; POSTGRES_URL from some other Vercel integrations.
const databaseUrl = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local.");

const client =
  globalForDb.pgClient ??
  postgres(databaseUrl, {
    // Serverless functions each hold their own pool, so keep it small.
    max: 5,
    // Required for transaction-mode poolers such as Neon's pooled connection string.
    prepare: false,
  });

if (process.env.NODE_ENV !== "production") globalForDb.pgClient = client;

export const db = drizzle(client, { schema });
