import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { createIsolatedTestDatabase } from "./pg-test-db";

let dropTestDb: () => Promise<void>;

describe("Account deletion", () => {
  before(async () => { dropTestDb = await createIsolatedTestDatabase(); });
  after(async () => {
    const { pool } = await import("../../db");
    await pool.end();
    await dropTestDb();
  });

  test("only accounts past the 30-day grace period are removed, with their posts", async () => {
    const { db, schema } = await import("../../db");
    const { purgeDeletedAccounts } = await import("../account");
    const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    const make = async (username: string, deletionRequestedAt: string | null) =>
      (await db.insert(schema.users).values({ email: `${username}@test.local`, username, passwordHash: "x", deletionRequestedAt }).returning())[0];
    const expired = await make("expired", daysAgo(31));
    await make("waiting", daysAgo(29));
    await make("active", null);
    await db.insert(schema.posts).values({ authorId: expired.id, kind: "text", body: "bye", audience: "everyone" });

    assert.equal(await purgeDeletedAccounts(), 1);
    assert.deepEqual((await db.select().from(schema.users)).map((u) => u.username).sort(), ["active", "waiting"]);
    assert.equal((await db.select().from(schema.posts)).length, 0);
  });
});
