import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { and, eq, or } from "drizzle-orm";
import { requireUser } from "@/lib/require-auth";
import { isMutedBy } from "@/lib/mutes";

const Schema = z.object({ targetUserId: z.string().uuid() });

export async function POST(req: NextRequest) {
  const { user, res } = await requireUser();
  if (!user) return res;

  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const { targetUserId } = parsed.data;
  if (targetUserId === user.id) return NextResponse.json({ error: "Cannot follow yourself" }, { status: 400 });

  const existing = await db
    .select()
    .from(schema.follows)
    .where(and(eq(schema.follows.followerId, user.id), eq(schema.follows.followingId, targetUserId)))
    .limit(1);

  if (existing.length > 0) {
    await db.delete(schema.follows).where(eq(schema.follows.id, existing[0].id));
    return NextResponse.json({ following: false });
  }

  const [blocked] = await db.select().from(schema.blocks).where(or(
    and(eq(schema.blocks.blockerId, user.id), eq(schema.blocks.blockedId, targetUserId)),
    and(eq(schema.blocks.blockerId, targetUserId), eq(schema.blocks.blockedId, user.id)))).limit(1);
  if (blocked) return NextResponse.json({ error: "Unable to follow this user" }, { status: 403 });

  const [profile] = await db.select().from(schema.profiles).where(eq(schema.profiles.userId, targetUserId)).limit(1);
  if (profile?.isPrivate) {
    const pair = and(eq(schema.followRequests.requesterId, user.id), eq(schema.followRequests.targetId, targetUserId));
    const cancelled = await db.delete(schema.followRequests).where(pair).returning();
    if (cancelled.length) return NextResponse.json({ following: false, requested: false });
    await db.insert(schema.followRequests).values({ requesterId: user.id, targetId: targetUserId }).onConflictDoNothing();
    return NextResponse.json({ following: false, requested: true });
  }

  await db.insert(schema.follows).values({ followerId: user.id, followingId: targetUserId });
  if (!(await isMutedBy(targetUserId, user.id))) {
    await db.insert(schema.notifications).values({
      userId: targetUserId,
      kind: "follow",
      actorId: user.id,
    });
  }
  return NextResponse.json({ following: true });
}
