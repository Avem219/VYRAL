import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { eq, and, gte } from "drizzle-orm";
import { requireUser } from "@/lib/require-auth";
import { canViewReel } from "@/lib/comments";

const ActionSchema = z.object({ action: z.enum(["view", "like", "unlike"]) });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const { id } = await params;

  const [reel] = await db.select().from(schema.reels).where(eq(schema.reels.id, id)).limit(1);
  if (!reel || !(await canViewReel(reel, user.id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const parsed = ActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  if (parsed.data.action === "view") {
    // Do not count self-views. Count at most one view per signed-in viewer,
    // per Reel, per 24-hour feature window to reduce replay inflation.
    if (reel.authorId !== user.id) {
      const FEATURE_WINDOW_MS = 24 * 60 * 60 * 1000;
      const activeWindowStart = new Date(Math.floor(Date.now() / FEATURE_WINDOW_MS) * FEATURE_WINDOW_MS).toISOString();
      const [existingView] = await db
        .select({ id: schema.contentViews.id })
        .from(schema.contentViews)
        .where(and(
          eq(schema.contentViews.targetType, "reel"),
          eq(schema.contentViews.targetId, id),
          eq(schema.contentViews.viewerId, user.id),
          gte(schema.contentViews.viewedAt, activeWindowStart),
        ))
        .limit(1);
      if (!existingView) {
        await db.insert(schema.contentViews).values({ targetType: "reel", targetId: id, viewerId: user.id });
      }
    }
  } else if (parsed.data.action === "like") {
    await db
      .insert(schema.reactions)
      .values({ userId: user.id, targetType: "reel", targetId: id, kind: "like" })
      .onConflictDoNothing();
  } else {
    await db
      .delete(schema.reactions)
      .where(and(eq(schema.reactions.userId, user.id), eq(schema.reactions.targetType, "reel"), eq(schema.reactions.targetId, id), eq(schema.reactions.kind, "like")));
  }

  return NextResponse.json({ ok: true });
}
