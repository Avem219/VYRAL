import { canSeeAuthor } from "@/lib/privacy";
import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/require-auth";

type Context = { params: Promise<{ username: string }> };
const notFound = () => NextResponse.json({ error: "Not found" }, { status: 404 });

async function findUser(username: string) {
  const [row] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, username.toLowerCase())).limit(1);
  return row;
}

async function hiddenFrom(userId: string) {
  const blocks = await db.select().from(schema.blocks);
  return new Set(blocks.filter((b) => b.blockerId === userId || b.blockedId === userId).map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId)));
}

export async function GET(req: NextRequest, { params }: Context) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const target = await findUser((await params).username);
  const hidden = await hiddenFrom(user.id);
  if (!target || hidden.has(target.id)) return notFound();
  const type = req.nextUrl.searchParams.get("type");

  let ids: string[];
  if (type === "blocked") {
    if (target.id !== user.id) return notFound();
    ids = (await db.select({ id: schema.blocks.blockedId }).from(schema.blocks).where(eq(schema.blocks.blockerId, user.id))).map((r) => r.id);
  } else {
    if (!(await canSeeAuthor(target.id, user.id))) return notFound();
    const followers = type !== "following";
    ids = (await db.select({ id: followers ? schema.follows.followerId : schema.follows.followingId }).from(schema.follows)
      .where(eq(followers ? schema.follows.followingId : schema.follows.followerId, target.id))).map((r) => r.id).filter((id) => !hidden.has(id));
  }
  if (!ids.length) return NextResponse.json({ items: [] });

  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase();
  const rows = await db.select({ id: schema.users.id, username: schema.users.username, displayName: schema.profiles.displayName, avatarUrl: schema.profiles.avatarUrl })
    .from(schema.users).leftJoin(schema.profiles, eq(schema.profiles.userId, schema.users.id)).where(inArray(schema.users.id, ids));
  const mine = new Set((await db.select({ id: schema.follows.followingId }).from(schema.follows).where(eq(schema.follows.followerId, user.id))).map((r) => r.id));
  const items = rows.filter((r) => !q || r.username.includes(q) || (r.displayName ?? "").toLowerCase().includes(q))
    .slice(0, 100).map((r) => ({ ...r, following: mine.has(r.id), me: r.id === user.id }));
  return NextResponse.json({ items });
}

/** Remove one of your own followers. */
export async function DELETE(req: NextRequest, { params }: Context) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const target = await findUser((await params).username);
  const follower = req.nextUrl.searchParams.get("follower") ?? "";
  if (!target || target.id !== user.id || !/^[0-9a-f-]{36}$/i.test(follower)) return notFound();
  await db.delete(schema.follows).where(and(eq(schema.follows.followerId, follower), eq(schema.follows.followingId, user.id)));
  return NextResponse.json({ ok: true });
}
