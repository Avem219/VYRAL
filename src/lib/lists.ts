import { and, eq, or } from "drizzle-orm";
import { db, schema } from "../db";

export type ListRole = "owner" | "editor" | "viewer";

/** The viewer's role on a list, or null when they have no access. */
export async function listRole(listId: string, userId: string): Promise<ListRole | null> {
  const [list] = await db.select().from(schema.lists).where(eq(schema.lists.id, listId)).limit(1);
  if (!list) return null;
  if (list.ownerId === userId) return "owner";
  const [member] = await db.select().from(schema.listMembers)
    .where(and(eq(schema.listMembers.listId, listId), eq(schema.listMembers.userId, userId))).limit(1);
  if (!member || (await isBlockedPair(list.ownerId, userId))) return null;
  return member.canEdit ? "editor" : "viewer";
}

export async function isBlockedPair(a: string, b: string) {
  const rows = await db.select().from(schema.blocks).where(or(
    and(eq(schema.blocks.blockerId, a), eq(schema.blocks.blockedId, b)),
    and(eq(schema.blocks.blockerId, b), eq(schema.blocks.blockedId, a)))).limit(1);
  return rows.length > 0;
}
