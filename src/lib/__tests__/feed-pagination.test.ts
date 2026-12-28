import { test } from "node:test";
import assert from "node:assert/strict";
import { pageOf, parseCursor } from "../feed-ranking";

test("feed pages do not repeat and end cleanly", () => {
  const all = Array.from({ length: 30 }, (_, i) => i);
  const seen: number[] = [];
  let cursor: string | null = null;
  do {
    const { asOf, offset } = parseCursor(cursor);
    const page = pageOf(all, asOf, offset);
    seen.push(...page.page);
    cursor = page.nextCursor;
  } while (cursor);
  assert.deepEqual(seen, all);
});
test("invalid cursors restart at the first page", () => {
  assert.equal(parseCursor("junk", 5).offset, 0);
});
