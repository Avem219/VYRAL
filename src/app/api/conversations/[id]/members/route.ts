import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/require-auth";
import { addGroupMember, removeGroupMember, MessagingAuthError } from "@/lib/messaging";

type Context = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Context) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const { id } = await params;
  const rows = z.string().uuid().safeParse(id).success ? await db.select({ id: schema.users.id, username: schema.users.username, isAdmin: schema.conversationMembers.isAdmin })
    .from(schema.conversationMembers).innerJoin(schema.users, eq(schema.users.id, schema.conversationMembers.userId))
    .where(eq(schema.conversationMembers.conversationId, id)) : [];
  if (!rows.some((r) => r.id === user.id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [conversation] = await db.select().from(schema.conversations).where(eq(schema.conversations.id, id)).limit(1);
  return NextResponse.json({ isGroup: conversation.isGroup, title: conversation.title, me: user.id, members: rows });
}

const Update = z.object({ title: z.string().trim().min(1).max(100).optional(), memberId: z.string().uuid().optional(), isAdmin: z.boolean().optional() });

/** Admins rename the group or change who is an admin. */
export async function PATCH(req: NextRequest, { params }: Context) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const { id } = await params;
  const parsed = Update.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const [conversation] = await db.select().from(schema.conversations).where(eq(schema.conversations.id, id)).limit(1);
  const [mine] = await db.select().from(schema.conversationMembers).where(and(eq(schema.conversationMembers.conversationId, id), eq(schema.conversationMembers.userId, user.id))).limit(1);
  if (!conversation?.isGroup || !mine?.isAdmin) return NextResponse.json({ error: "Group admin rights required" }, { status: 403 });
  const { title, memberId, isAdmin } = parsed.data;
  if (title) await db.update(schema.conversations).set({ title }).where(eq(schema.conversations.id, id));
  // Admins can't demote themselves, so the group always keeps one.
  if (memberId && memberId !== user.id && isAdmin !== undefined) {
    await db.update(schema.conversationMembers).set({ isAdmin }).where(and(eq(schema.conversationMembers.conversationId, id), eq(schema.conversationMembers.userId, memberId)));
  }
  return NextResponse.json({ ok: true });
}

const Schema = z.object({ memberId: z.string().uuid() });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const { id } = await params;

  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  try {
    await addGroupMember(id, user.id, parsed.data.memberId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof MessagingAuthError) return NextResponse.json({ error: e.message }, { status: 403 });
    throw e;
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const { id } = await params;

  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  try {
    await removeGroupMember(id, user.id, parsed.data.memberId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof MessagingAuthError) return NextResponse.json({ error: e.message }, { status: 403 });
    throw e;
  }
}
