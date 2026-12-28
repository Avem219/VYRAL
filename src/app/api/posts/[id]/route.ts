import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/require-auth";
import { nowTimestamp } from "@/lib/time";

const Update = z.object({
  body: z.string().trim().max(3000).optional(),
  audience: z.enum(["everyone", "connections", "nobody"]).optional(),
}).refine((v) => v.body !== undefined || v.audience !== undefined, "Nothing to change");

type Context = { params: Promise<{ id: string }> };
const notFound = () => NextResponse.json({ error: "Not found" }, { status: 404 });

// Ownership is part of every query, so other people's posts look like missing ones.
async function ownPost(id: string, userId: string) {
  if (!z.string().uuid().safeParse(id).success) return null;
  const [post] = await db.select().from(schema.posts).where(and(eq(schema.posts.id, id), eq(schema.posts.authorId, userId))).limit(1);
  return post ?? null;
}

export async function PATCH(req: NextRequest, { params }: Context) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const post = await ownPost((await params).id, user.id);
  if (!post) return notFound();
  const parsed = Update.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  if (parsed.data.body === "" && !post.mediaJson) return NextResponse.json({ error: "A text post can't be empty" }, { status: 400 });
  await db.update(schema.posts).set({ ...parsed.data, updatedAt: nowTimestamp() }).where(eq(schema.posts.id, post.id));
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: Context) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const post = await ownPost((await params).id, user.id);
  if (!post) return notFound();
  await db.transaction(async (tx) => {
    await tx.delete(schema.reactions).where(and(eq(schema.reactions.targetType, "post"), eq(schema.reactions.targetId, post.id)));
    await tx.delete(schema.saves).where(and(eq(schema.saves.targetType, "post"), eq(schema.saves.targetId, post.id)));
    await tx.delete(schema.comments).where(eq(schema.comments.postId, post.id));
    await tx.delete(schema.posts).where(eq(schema.posts.id, post.id));
  });
  return NextResponse.json({ ok: true });
}
