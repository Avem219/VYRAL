import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/require-auth";
import { isBlockedPair, listRole } from "@/lib/lists";

type Context = { params: Promise<{ id: string }> };
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });
const text = z.string().trim().min(1).max(300);
const uuid = z.string().uuid();

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("rename"), title: z.string().trim().min(1).max(100) }),
  z.object({ action: z.literal("delete") }),
  z.object({ action: z.literal("add"), body: text }),
  z.object({ action: z.literal("edit"), itemId: uuid, body: text.optional(), done: z.boolean().optional() }),
  z.object({ action: z.literal("remove"), itemId: uuid }),
  z.object({ action: z.literal("share"), userId: uuid, canEdit: z.boolean() }),
  z.object({ action: z.literal("unshare"), userId: uuid }),
]);

async function access(params: Context["params"], userId: string) {
  const { id } = await params;
  const role = uuid.safeParse(id).success ? await listRole(id, userId) : null;
  return { id, role };
}

export async function GET(_req: NextRequest, { params }: Context) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const { id, role } = await access(params, user.id);
  if (!role) return fail(404, "Not found");
  const [list] = await db.select().from(schema.lists).where(eq(schema.lists.id, id)).limit(1);
  const items = await db.select().from(schema.listItems).where(eq(schema.listItems.listId, id)).orderBy(asc(schema.listItems.createdAt), asc(schema.listItems.id));
  const members = role === "owner" ? await db.select({ id: schema.users.id, username: schema.users.username, canEdit: schema.listMembers.canEdit })
    .from(schema.listMembers).innerJoin(schema.users, eq(schema.users.id, schema.listMembers.userId)).where(eq(schema.listMembers.listId, id)) : [];
  return NextResponse.json({ title: list.title, role, items, members });
}

export async function POST(req: NextRequest, { params }: Context) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const { id, role } = await access(params, user.id);
  if (!role) return fail(404, "Not found");
  const parsed = Action.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, "Invalid input");
  const data = parsed.data;

  if (data.action === "add" || data.action === "edit" || data.action === "remove") {
    if (role === "viewer") return fail(403, "You can only view this list.");
    if (data.action === "add") await db.insert(schema.listItems).values({ listId: id, body: data.body });
    else {
      const item = and(eq(schema.listItems.id, data.itemId), eq(schema.listItems.listId, id));
      if (data.action === "remove") await db.delete(schema.listItems).where(item);
      else if (data.body !== undefined || data.done !== undefined) await db.update(schema.listItems).set({ body: data.body, done: data.done }).where(item);
    }
    return NextResponse.json({ ok: true });
  }

  // Anyone may remove themselves; everything else belongs to the owner.
  if (role !== "owner" && !(data.action === "unshare" && data.userId === user.id)) return fail(403, "Only the owner can do that.");

  if (data.action === "rename") await db.update(schema.lists).set({ title: data.title }).where(eq(schema.lists.id, id));
  else if (data.action === "delete") await db.delete(schema.lists).where(eq(schema.lists.id, id));
  else if (data.action === "unshare") await db.delete(schema.listMembers).where(and(eq(schema.listMembers.listId, id), eq(schema.listMembers.userId, data.userId)));
  else {
    const [target] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, data.userId)).limit(1);
    if (!target || target.id === user.id || (await isBlockedPair(user.id, data.userId))) return fail(403, "You can't share with this person.");
    await db.insert(schema.listMembers).values({ listId: id, userId: data.userId, canEdit: data.canEdit })
      .onConflictDoUpdate({ target: [schema.listMembers.listId, schema.listMembers.userId], set: { canEdit: data.canEdit } });
  }
  return NextResponse.json({ ok: true });
}
