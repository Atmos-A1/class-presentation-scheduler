import { db } from "@/db";
import { audit_log } from "@/db/schema";

/** Best-effort audit trail; never fails the primary action. */
export async function writeAuditLog(
  action: string,
  sprintId: string | null,
  payload: unknown = {},
): Promise<void> {
  if (!db) return;
  try {
    await db.insert(audit_log).values({
      actor: "owner",
      action,
      sprint_id: sprintId,
      payload: payload as never,
      created_at: new Date().toISOString(),
    });
  } catch {
    // Best-effort: an audit failure must not roll back the owner's change.
  }
}
