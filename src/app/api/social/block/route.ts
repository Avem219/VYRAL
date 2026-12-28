import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { and, eq, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/require-auth";

const Body = z.object({ targetUserId: z.string().uuid(), blocked: z.boolean() });

export async function POST(req: NextRequest) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.targetUserId === user.id) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const { targetUserId: other, blocked } = parsed.data;
  const mine = and(eq(schema.blocks.blockerId, user.id), eq(schema.blocks.blockedId, other));
  const [target] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, other)).limit(1);
  if (!target) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await db.transaction(async (tx) => {
    await tx.delete(schema.blocks).where(mine);
    if (!blocked) return;
    await tx.insert(schema.blocks).values({ blockerId: user.id, blockedId: other });
    await tx.delete(schema.follows).where(or(
      and(eq(schema.follows.followerId, user.id), eq(schema.follows.followingId, other)),
      and(eq(schema.follows.followerId, other), eq(schema.follows.followingId, user.id))));
    await tx.delete(schema.followRequests).where(or(
      and(eq(schema.followRequests.requesterId, user.id), eq(schema.followRequests.targetId, other)),
      and(eq(schema.followRequests.requesterId, other), eq(schema.followRequests.targetId, user.id))));
    await tx.delete(schema.connections).where(or(
      and(eq(schema.connections.requesterId, user.id), eq(schema.connections.addresseeId, other)),
      and(eq(schema.connections.requesterId, other), eq(schema.connections.addresseeId, user.id))));
  });
  return NextResponse.json({ blocked });
}
