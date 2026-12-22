import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

function make() {
  const g = globalThis as any;
  const client = g.__pg ?? (g.__pg = postgres(process.env.DATABASE_URL!, { prepare: false, max: 5 }));
  return drizzle(client, { schema });
}
let inst: ReturnType<typeof make> | undefined;
// lazy so `next build` doesn't need DATABASE_URL
export const db = new Proxy({} as ReturnType<typeof make>, {
  get: (_, p) => (inst ??= make())[p as keyof ReturnType<typeof make>],
});
