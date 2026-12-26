import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/require-auth";
import { emitToConversation } from "@/lib/realtime";

async function ownedMessage(messageId: string, userId: string) {
  const rows = await db.select({ message: schema.messages })
    .from(schema.messages)
    .innerJoin(schema.conversationMembers, eq(schema.conversationMembers.conversationId, schema.messages.conversationId))
    .where(and(eq(schema.messages.id, messageId), eq(schema.conversationMembers.userId, userId)))
    .limit(1);
  return rows[0]?.message ?? null;
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const { id } = await params;
  const parsed = await req.json().catch(() => null) as { body?: unknown } | null;
  if (!parsed || typeof parsed.body !== "string" || !parsed.body.trim() || parsed.body.length > 3000) {
    return NextResponse.json({ error: "Message must contain 1–3000 characters." }, { status: 400 });
  }
  const message = await ownedMessage(id, user.id);
  if (!message) return NextResponse.json({ error: "Message not found." }, { status: 404 });
  if (message.senderId !== user.id) return NextResponse.json({ error: "You can only edit your own messages." }, { status: 403 });
  if (message.kind !== "text") return NextResponse.json({ error: "Only text messages can be edited." }, { status: 400 });
  const [updated] = await db.update(schema.messages).set({ body: parsed.body.trim(), updatedAt: new Date().toISOString() }).where(eq(schema.messages.id, id)).returning();
  emitToConversation(message.conversationId, "message:update", updated);
  return NextResponse.json({ message: updated });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const { id } = await params;
  const message = await ownedMessage(id, user.id);
  if (!message) return NextResponse.json({ error: "Message not found." }, { status: 404 });
  if (message.senderId !== user.id) return NextResponse.json({ error: "You can only delete your own messages." }, { status: 403 });
  const [updated] = await db.update(schema.messages).set({ kind: "deleted", body: null, mediaId: null, updatedAt: new Date().toISOString() }).where(eq(schema.messages.id, id)).returning();
  emitToConversation(message.conversationId, "message:update", updated);
  return NextResponse.json({ message: updated });
}
