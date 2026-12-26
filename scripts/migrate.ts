// Applies every drizzle/*.sql file in order. All statements are idempotent, so re-running is safe.
import { readdirSync, readFileSync } from "fs";
import postgres from "postgres";

async function main() {
  const sql = postgres(process.env.DATABASE_URL!, { prepare: false, max: 1 });
  for (const f of readdirSync("drizzle").filter((x) => x.endsWith(".sql")).sort()) {
    await sql.unsafe(readFileSync(`drizzle/${f}`, "utf8"));
    console.log("applied", f);
  }
  await sql.end();
}
main().catch((e) => { console.error(e.message); process.exit(1); });
