import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { D1Database, Env } from "@/pipeline/env";

/** The D1 database the cron pipeline fills. Null when running without the binding (plain next dev). */
export function getDb(): D1Database | null {
  try {
    return (getCloudflareContext().env as unknown as Partial<Env>).DB ?? null;
  } catch {
    return null;
  }
}
