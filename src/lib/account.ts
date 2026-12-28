import { and, isNotNull, lt } from "drizzle-orm";
import { db, schema } from "../db";

export const DELETION_GRACE_DAYS = 30;

/** Permanently removes accounts whose deletion grace period has ended. Signing in clears the request. */
export async function purgeDeletedAccounts(now = Date.now()) {
  const cutoff = new Date(now - DELETION_GRACE_DAYS * 86_400_000).toISOString();
  const removed = await db.delete(schema.users)
    .where(and(isNotNull(schema.users.deletionRequestedAt), lt(schema.users.deletionRequestedAt, cutoff)))
    .returning({ id: schema.users.id });
  return removed.length;
}
