// Drizzle client for Supabase Postgres.
// Reads DATABASE_URL from env. When unset (e.g. no DB provisioned), `db` is null
// and callers must guard; this keeps `npm run build` green without a live DB.
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;

export const db = url
  ? drizzle(postgres(url, { prepare: false }), { schema })
  : null;

export type Db = NonNullable<typeof db>;