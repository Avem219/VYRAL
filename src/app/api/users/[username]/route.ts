import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@/db";
import { and, eq, or, sql } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";

export async function GET(req: NextRequest, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const viewer = await getCurrentUser();

  const [targetUser] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.username, username.toLowerCase()))
    .limit(1);
  if (!targetUser) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (viewer) {
    const blocked = await db
      .select()
      .from(schema.blocks)
      .where(
        or(
          and(eq(schema.blocks.blockerId, viewer.id), eq(schema.blocks.blockedId, targetUser.id)),
          and(eq(schema.blocks.blockerId, targetUser.id), eq(schema.blocks.blockedId, viewer.id))
        )
      )
      .limit(1);
    if (blocked.length > 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [profile] = await db.select().from(schema.profiles).where(eq(schema.profiles.userId, targetUser.id)).limit(1);

  const isSelf = viewer?.id === targetUser.id;
  const isConnected = viewer
    ? (
        await db
          .select()
          .from(schema.connections)
          .where(
            and(
              eq(schema.connections.status, "accepted"),
              or(
                and(eq(schema.connections.requesterId, viewer.id), eq(schema.connections.addresseeId, targetUser.id)),
                and(eq(schema.connections.requesterId, targetUser.id), eq(schema.connections.addresseeId, viewer.id))
              )
            )
          )
          .limit(1)
      ).length > 0
    : false;

  const interests = await db.select().from(schema.interests).where(eq(schema.interests.userId, targetUser.id));
  const socialLinksRaw = await db.select().from(schema.socialLinks).where(eq(schema.socialLinks.userId, targetUser.id));
  const socialLinks = socialLinksRaw.filter((l) => {
    if (isSelf) return true;
    if (l.visibility === "everyone") return true;
    if (l.visibility === "connections") return isConnected;
    return false;
  });

  const [followerCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.follows)
    .where(eq(schema.follows.followingId, targetUser.id));
  const [followingCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.follows)
    .where(eq(schema.follows.followerId, targetUser.id));
  const [followingRow] = viewer ? await db
    .select()
    .from(schema.follows)
    .where(and(eq(schema.follows.followerId, viewer.id), eq(schema.follows.followingId, targetUser.id)))
    .limit(1) : [];

  const [postCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.posts)
    .where(
      isSelf
        ? eq(schema.posts.authorId, targetUser.id)
        : and(eq(schema.posts.authorId, targetUser.id), eq(schema.posts.audience, "everyone"))
    );

  const [followsYouRow] = viewer && !isSelf ? await db.select().from(schema.follows)
    .where(and(eq(schema.follows.followerId, targetUser.id), eq(schema.follows.followingId, viewer.id))).limit(1) : [];
  const [likes] = await db.select({ count: sql<number>`count(*)::int` }).from(schema.reactions)
    .innerJoin(schema.posts, sql`${schema.posts.id}::text = ${schema.reactions.targetId}::text`)
    .where(and(eq(schema.reactions.targetType, "post"), eq(schema.reactions.kind, "like"), eq(schema.posts.authorId, targetUser.id)));
  // People you follow who also follow this profile.
  const mutuals = viewer && !isSelf ? await db.select({ username: schema.users.username }).from(schema.follows)
    .innerJoin(schema.users, eq(schema.users.id, schema.follows.followerId))
    .where(and(eq(schema.follows.followingId, targetUser.id),
      sql`${schema.follows.followerId} in (select following_id from follows where follower_id = ${viewer.id})`)).limit(3) : [];

  const [requestRow] = viewer && !isSelf ? await db.select().from(schema.followRequests)
    .where(and(eq(schema.followRequests.requesterId, viewer.id), eq(schema.followRequests.targetId, targetUser.id))).limit(1) : [];

  if (viewer) {
    await db.insert(schema.profileViews).values({ profileUserId: targetUser.id, viewerId: viewer.id });
  }

  return NextResponse.json({
    user: { id: targetUser.id, username: targetUser.username },
    profile,
    interests: interests.map((i) => i.label),
    socialLinks,
    isSelf,
    isConnected,
    followerCount: followerCount?.count ?? 0,
    followingCount: followingCount?.count ?? 0,
    postCount: postCount?.count ?? 0,
    following: !!followingRow,
    requested: !!requestRow,
    followsYou: !!followsYouRow,
    likeCount: likes?.count ?? 0,
    mutuals: mutuals.map((m) => m.username),
  });
}
