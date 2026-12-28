import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { createIsolatedTestDatabase } from "./pg-test-db";

let dropTestDb: () => Promise<void>;

describe("Shared list access", () => {
  before(async () => { dropTestDb = await createIsolatedTestDatabase(); });
  after(async () => {
    const { pool } = await import("../../db");
    await pool.end();
    await dropTestDb();
  });

  test("roles follow sharing, and a block removes access", async () => {
    const { db, schema } = await import("../../db");
    const { listRole } = await import("../lists");
    const make = async (name: string) => (await db.insert(schema.users).values({ email: `${name}@test.local`, username: name, passwordHash: "x" }).returning())[0];
    const [owner, editor, viewer, stranger] = [await make("o"), await make("e"), await make("v"), await make("s")];
    const [list] = await db.insert(schema.lists).values({ ownerId: owner.id, title: "Trip" }).returning();
    await db.insert(schema.listMembers).values([{ listId: list.id, userId: editor.id, canEdit: true }, { listId: list.id, userId: viewer.id }]);

    assert.equal(await listRole(list.id, owner.id), "owner");
    assert.equal(await listRole(list.id, editor.id), "editor");
    assert.equal(await listRole(list.id, viewer.id), "viewer");
    assert.equal(await listRole(list.id, stranger.id), null);
    await db.insert(schema.blocks).values({ blockerId: owner.id, blockedId: editor.id });
    assert.equal(await listRole(list.id, editor.id), null);
  });
});
