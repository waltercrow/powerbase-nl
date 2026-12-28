import "server-only";
import path from "node:path";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { pbDb?: Promise<Db> };

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { Pool } = await import("pg");
    const { attachDatabasePool } = await import("@vercel/functions/db-connections");
    const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 10_000, keepAlive: true });
    // O Neon derruba conexões paradas. Sem este ouvinte, a queda de uma delas derruba o servidor no meio de um pedido.
    pool.on("error", (e) => console.warn("Conexão parada com o banco caiu:", e.message));
    // Fecha as conexões paradas antes de a Vercel congelar a função, para o próximo pedido não pegar uma conexão morta.
    attachDatabasePool(pool);
    return drizzle(pool, { schema });
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL não configurada.");
  }
  // Desenvolvimento sem Postgres: banco local em .data/, migrado automaticamente.
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { mkdirSync } = await import("node:fs");
  const dataDir = path.join(process.cwd(), ".data");
  mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(path.join(dataDir, "pglite"));
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return db as unknown as Db;
}

export function getDb(): Promise<Db> {
  globalForDb.pbDb ??= connect().catch((err) => {
    globalForDb.pbDb = undefined; // tenta de novo na próxima requisição
    throw err;
  });
  return globalForDb.pbDb;
}

export { schema };
