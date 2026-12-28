import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import crypto from "crypto";
import { and, desc, eq, gt, isNull, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/require-auth";
import { SESSION_COOKIE, hashPassword, verifyPassword, rateLimit, destroySession } from "@/lib/auth";

async function currentTokenHash() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value ?? "";
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function GET() {
  const { user, res } = await requireUser();
  if (!user) return res;
  const current = await currentTokenHash();
  const rows = await db.select().from(schema.sessions)
    .where(and(eq(schema.sessions.userId, user.id), isNull(schema.sessions.revokedAt), gt(schema.sessions.expiresAt, new Date().toISOString())))
    .orderBy(desc(schema.sessions.createdAt));
  return NextResponse.json({ sessions: rows.map((s) => ({ id: s.id, device: s.userAgent ?? "Unknown device", createdAt: s.createdAt, current: s.tokenHash === current })) });
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("password"), current: z.string().max(72), next: z.string().min(8).max(72) }),
  z.object({ action: z.literal("revoke"), sessionId: z.string().uuid().optional() }),
  z.object({ action: z.literal("delete"), current: z.string().max(72) }),
]);

export async function POST(req: NextRequest) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input. New passwords need 8 to 72 characters." }, { status: 400 });
  const data = parsed.data;
  const others = and(eq(schema.sessions.userId, user.id), ne(schema.sessions.tokenHash, await currentTokenHash()));
  const revokedAt = new Date().toISOString();

  if (data.action === "revoke") {
    // With no id, sign out every other device. An id can only match your own sessions.
    await db.update(schema.sessions).set({ revokedAt })
      .where(data.sessionId ? and(eq(schema.sessions.userId, user.id), eq(schema.sessions.id, data.sessionId)) : others);
    return NextResponse.json({ ok: true });
  }

  if (!rateLimit(`account:${user.id}`, 5, 60_000).allowed) return NextResponse.json({ error: "Too many attempts. Try again shortly." }, { status: 429 });
  if (!(await verifyPassword(data.current, user.passwordHash))) return NextResponse.json({ error: "Current password is incorrect." }, { status: 403 });

  if (data.action === "password") {
    await db.update(schema.users).set({ passwordHash: await hashPassword(data.next) }).where(eq(schema.users.id, user.id));
    await db.update(schema.sessions).set({ revokedAt }).where(others);
    return NextResponse.json({ ok: true });
  }

  await db.update(schema.users).set({ deletionRequestedAt: revokedAt }).where(eq(schema.users.id, user.id));
  await db.update(schema.sessions).set({ revokedAt }).where(others);
  await destroySession();
  return NextResponse.json({ ok: true });
}
