import { and, eq, ne } from "drizzle-orm";
import { db, schema } from "@/db";

/** Private accounts whose content this viewer may not see (null = logged out). */
export async function hiddenAuthorIds(viewerId: string | null): Promise<Set<string>> {
  const rows = await db.select({ id: schema.profiles.userId }).from(schema.profiles)
    .where(viewerId ? and(eq(schema.profiles.isPrivate, true), ne(schema.profiles.userId, viewerId)) : eq(schema.profiles.isPrivate, true));
  const hidden = new Set(rows.map((r) => r.id));
  if (viewerId && hidden.size) {
    const followed = await db.select({ id: schema.follows.followingId }).from(schema.follows).where(eq(schema.follows.followerId, viewerId));
    for (const row of followed) hidden.delete(row.id);
  }
  return hidden;
}

export async function canSeeAuthor(authorId: string, viewerId: string | null): Promise<boolean> {
  if (authorId === viewerId) return true;
  const [profile] = await db.select({ isPrivate: schema.profiles.isPrivate }).from(schema.profiles).where(eq(schema.profiles.userId, authorId)).limit(1);
  if (!profile?.isPrivate) return true;
  if (!viewerId) return false;
  const [follow] = await db.select({ id: schema.follows.id }).from(schema.follows)
    .where(and(eq(schema.follows.followerId, viewerId), eq(schema.follows.followingId, authorId))).limit(1);
  return !!follow;
}
