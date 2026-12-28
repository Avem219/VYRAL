import { canSeeAuthor } from "@/lib/privacy";
import { NextRequest, NextResponse } from "next/server";
import { eq, like, and, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { getStorageProvider } from "@/lib/storage";
import { isStoryAudienceAuthorized } from "@/lib/stories";
import { canViewPost } from "@/lib/posts";

const MEDIA_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

async function isAuthorizedForMedia(
  mediaId: string,
  viewerId: string | null
): Promise<boolean> {
  // Check every possible reference. A media item is accessible if at least
  // one of its legitimate references permits this viewer to see it.
  const [
    avatarOwners,
    expressMessages,
    stories,
    reels,
    messages,
    posts,
  ] = await Promise.all([
    db
      .select({ id: schema.profiles.id })
      .from(schema.profiles)
      .where(eq(schema.profiles.avatarUrl, `/api/media/${mediaId}`))
      .limit(1),

    db
      .select()
      .from(schema.expressMessages)
      .where(eq(schema.expressMessages.mediaId, mediaId)),

    db
      .select()
      .from(schema.stories)
      .where(eq(schema.stories.mediaId, mediaId)),

    db
      .select()
      .from(schema.reels)
      .where(eq(schema.reels.mediaId, mediaId)),

    db
      .select()
      .from(schema.messages)
      .where(eq(schema.messages.mediaId, mediaId)),

    db
      .select()
      .from(schema.posts)
      .where(like(schema.posts.mediaJson, `%"${mediaId}"%`)),
  ]);

  // Current profile avatars are public by design.
  if (avatarOwners.length > 0) return true;

  // Express attachments are visible only to their sender or recipient.
  if (
    viewerId &&
    expressMessages.some(
      (message) =>
        message.senderId === viewerId ||
        message.recipientId === viewerId
    )
  ) {
    return true;
  }

  // Stories use the same audience, circle and block rules as the Stories API.
  if (viewerId) {
    for (const story of stories) {
      if (await isStoryAudienceAuthorized(story, viewerId)) return true;
    }
  }

  // Reels: everyone can view public reels; restricted reels require
  // an accepted connection with the author.
  for (const reel of reels) {
    if (!(await canSeeAuthor(reel.authorId, viewerId))) continue;
    if (reel.audience === "everyone") return true;
    if (!viewerId) continue;

    const [connection] = await db
      .select({ id: schema.connections.id })
      .from(schema.connections)
      .where(
        and(
          eq(schema.connections.status, "accepted"),
          or(
            and(
              eq(schema.connections.requesterId, viewerId),
              eq(schema.connections.addresseeId, reel.authorId)
            ),
            and(
              eq(schema.connections.requesterId, reel.authorId),
              eq(schema.connections.addresseeId, viewerId)
            )
          )
        )
      )
      .limit(1);

    if (connection) return true;
  }

  // Message attachments require conversation membership.
  if (viewerId) {
    for (const message of messages) {
      const [membership] = await db
        .select({ id: schema.conversationMembers.id })
        .from(schema.conversationMembers)
        .where(
          and(
            eq(
              schema.conversationMembers.conversationId,
              message.conversationId
            ),
            eq(schema.conversationMembers.userId, viewerId)
          )
        )
        .limit(1);

      if (membership) return true;
    }
  }

  // Posts use their full audience and block authorization rules.
  for (const post of posts) {
    if (post.audience === "everyone" && !viewerId && (await canSeeAuthor(post.authorId, null))) return true;
    if (viewerId && (await canViewPost(post, viewerId))) return true;
  }

  return false;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const viewer = await getCurrentUser();

  const [row] = await db
    .select()
    .from(schema.media)
    .where(eq(schema.media.id, id))
    .limit(1);

  if (!row || row.status !== "ready") {
    return NextResponse.json(
      { error: "Not found" },
      { status: 404, headers: MEDIA_HEADERS }
    );
  }

  // The owner can access their own media. Everyone else must pass
  // authorization against the content referencing the media.
  if (viewer?.id !== row.ownerId) {
    const authorized = await isAuthorizedForMedia(
      row.id,
      viewer?.id ?? null
    );

    if (!authorized) {
      return NextResponse.json(
        { error: "Not found" },
        { status: 404, headers: MEDIA_HEADERS }
      );
    }
  }

  const provider = getStorageProvider();
  const rangeHeader = req.headers.get("range");

  if (rangeHeader) {
    const ranged = await provider.getRange(row.storageKey, rangeHeader);

    if (!ranged) {
      return new NextResponse(null, {
        status: 416,
        headers: {
          ...MEDIA_HEADERS,
          "Content-Range": `bytes */${row.sizeBytes}`,
          "Accept-Ranges": "bytes",
        },
      });
    }

    return new NextResponse(new Uint8Array(ranged.data), {
      status: 206,
      headers: {
        ...MEDIA_HEADERS,
        "Content-Type": row.mimeType,
        "Content-Length": String(ranged.contentLength),
        "Content-Range":
          ranged.contentRange ??
          `bytes 0-${ranged.contentLength - 1}/${ranged.totalSize ?? row.sizeBytes}`,
        "Accept-Ranges": "bytes",
      },
    });
  }

  const bytes = await provider.get(row.storageKey);

  if (!bytes) {
    return NextResponse.json(
      { error: "Not found" },
      { status: 404, headers: MEDIA_HEADERS }
    );
  }

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      ...MEDIA_HEADERS,
      "Content-Type": row.mimeType,
      "Content-Length": String(bytes.length),
      "Accept-Ranges": "bytes",
    },
  });
}
