import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/require-auth";
import { BIO_LIMIT, Link, Username, usernameLockedUntil } from "@/lib/profile-rules";
import { getMediaUrl } from "@/lib/storage";

const Schema = z.object({
  displayName: z.string().min(1).max(60).optional(),
  bio: z.string().max(BIO_LIMIT, `Bio can be up to ${BIO_LIMIT} characters`).optional(),
  username: Username.optional(),
  links: z.array(Link).max(5).optional(),
  theme: z.enum(["minimal", "obsidian", "signal", "aerodynamic", "immersive"]).optional(),
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  discoverability: z.enum(["everyone", "connections", "discoverable", "nobody"]).optional(),
  proximityDiscoverable: z.boolean().optional(),
  isPrivate: z.boolean().optional(),
  layout: z.string().max(4000).optional(),
  avatarMediaId: z.string().uuid().optional(),
  profileMusicUrl: z.string().url().max(1000).nullable().optional(),
});

/** Current links, or with ?username= whether that name is free. */
export async function GET(req: NextRequest) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const wanted = req.nextUrl.searchParams.get("username");
  if (wanted !== null) {
    const parsed = Username.safeParse(wanted);
    if (!parsed.success) return NextResponse.json({ available: false, reason: parsed.error.issues[0].message });
    const [taken] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, parsed.data)).limit(1);
    return NextResponse.json({ available: !taken || taken.id === user.id });
  }
  const links = await db.select({ platform: schema.socialLinks.platform, url: schema.socialLinks.url }).from(schema.socialLinks).where(eq(schema.socialLinks.userId, user.id));
  return NextResponse.json({ links, lockedUntil: usernameLockedUntil(user.usernameChangedAt) });
}

export async function PATCH(req: NextRequest) {
  const { user, res } = await requireUser();
  if (!user) return res;

  const parsed = Schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });

  const { avatarMediaId, username, links, ...rest } = parsed.data;

  if (username && username !== user.username) {
    const until = usernameLockedUntil(user.usernameChangedAt);
    if (until) return NextResponse.json({ error: `You can change your username again on ${until.toDateString()}.` }, { status: 429 });
    const [taken] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, username)).limit(1);
    if (taken) return NextResponse.json({ error: "That username is taken." }, { status: 409 });
    try {
      await db.update(schema.users).set({ username, usernameChangedAt: new Date().toISOString() }).where(eq(schema.users.id, user.id));
    } catch {
      return NextResponse.json({ error: "That username is taken." }, { status: 409 });
    }
  }
  if (links) {
    await db.transaction(async (tx) => {
      await tx.delete(schema.socialLinks).where(eq(schema.socialLinks.userId, user.id));
      if (links.length) await tx.insert(schema.socialLinks).values(links.map((l) => ({ userId: user.id, ...l })));
    });
  }
  const updates: Partial<typeof schema.profiles.$inferInsert> = { ...rest };

  if (avatarMediaId) {
    const [media] = await db.select().from(schema.media).where(eq(schema.media.id, avatarMediaId)).limit(1);
    if (!media || media.ownerId !== user.id || media.kind !== "image") {
      return NextResponse.json({ error: "Photo not found, not yours, or not an image" }, { status: 403 });
    }
    updates.avatarUrl = await getMediaUrl(media);
  }

  const mine = eq(schema.profiles.userId, user.id);
  const [updated] = Object.keys(updates).length
    ? await db.update(schema.profiles).set(updates).where(mine).returning()
    : await db.select().from(schema.profiles).where(mine);

  // Going public approves everyone who was waiting.
  if (parsed.data.isPrivate === false) {
    await db.transaction(async (tx) => {
      const waiting = await tx.delete(schema.followRequests).where(eq(schema.followRequests.targetId, user.id)).returning();
      if (waiting.length) await tx.insert(schema.follows).values(waiting.map((r) => ({ followerId: r.requesterId, followingId: user.id }))).onConflictDoNothing();
    });
  }

  return NextResponse.json({ profile: updated });
}
