import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/require-auth";

export async function GET() {
  const { user, res } = await requireUser();
  if (!user) return res;
  const ids = (await db.select({ id: schema.followRequests.requesterId }).from(schema.followRequests)
    .where(eq(schema.followRequests.targetId, user.id))).map((r) => r.id);
  const items = ids.length ? await db.select({ id: schema.users.id, username: schema.users.username, displayName: schema.profiles.displayName, avatarUrl: schema.profiles.avatarUrl })
    .from(schema.users).leftJoin(schema.profiles, eq(schema.profiles.userId, schema.users.id)).where(inArray(schema.users.id, ids)) : [];
  return NextResponse.json({ items });
}

const Body = z.object({ requesterId: z.string().uuid(), accept: z.boolean() });

export async function POST(req: NextRequest) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const { requesterId, accept } = parsed.data;
  const found = await db.transaction(async (tx) => {
    const [request] = await tx.delete(schema.followRequests)
      .where(and(eq(schema.followRequests.targetId, user.id), eq(schema.followRequests.requesterId, requesterId))).returning();
    if (request && accept) await tx.insert(schema.follows).values({ followerId: requesterId, followingId: user.id }).onConflictDoNothing();
    return !!request;
  });
  return found ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
