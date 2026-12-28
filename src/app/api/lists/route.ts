import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { desc, eq, inArray, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/require-auth";
import { listRole } from "@/lib/lists";

export async function GET() {
  const { user, res } = await requireUser();
  if (!user) return res;
  const shared = (await db.select({ id: schema.listMembers.listId }).from(schema.listMembers).where(eq(schema.listMembers.userId, user.id))).map((r) => r.id);
  const rows = await db.select().from(schema.lists)
    .where(or(eq(schema.lists.ownerId, user.id), shared.length ? inArray(schema.lists.id, shared) : undefined))
    .orderBy(desc(schema.lists.createdAt));
  const items = [];
  for (const list of rows) if (await listRole(list.id, user.id)) items.push({ id: list.id, title: list.title, mine: list.ownerId === user.id });
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const { user, res } = await requireUser();
  if (!user) return res;
  const parsed = z.object({ title: z.string().trim().min(1).max(100) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Give the list a name." }, { status: 400 });
  const [list] = await db.insert(schema.lists).values({ ownerId: user.id, title: parsed.data.title }).returning();
  return NextResponse.json({ list });
}
