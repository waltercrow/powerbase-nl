// Aplica as migrações em DATABASE_URL. Rodado antes do build na Vercel.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log("DATABASE_URL vazia: nada a migrar (o modo local migra sozinho).");
    return;
  }
  const pool = new Pool({ connectionString: url });
  await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
  await pool.end();
  console.log("Migrações aplicadas.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
