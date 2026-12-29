// Drizzle client for Supabase Postgres.
// Reads DATABASE_URL from env. When unset (e.g. no DB provisioned), `db` is null
// and callers must guard; this keeps `npm run build` green without a live DB.
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;

export const db = url
  ? drizzle(
      postgres(url, {
        // Supabase transaction pooler: no prepared statements; fail fast if the
        // pooler is unreachable so a request cannot hang until the platform timeout.
        prepare: false,
        connect_timeout: 10,
        idle_timeout: 20,
        query_timeout: 20,
        cancel_timeout: 5,
        max: 5,
      }),
      { schema },
    )
  : null;

export type Db = NonNullable<typeof db>;