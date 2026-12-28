import { test } from "node:test";
import assert from "node:assert/strict";
import { Link, Username, usernameLockedUntil } from "../profile-rules";

test("username can change only every 30 days", () => {
  const now = Date.parse("2026-12-28T00:00:00Z");
  assert.ok(usernameLockedUntil("2026-12-01T00:00:00Z", now));
  assert.equal(usernameLockedUntil("2026-11-01T00:00:00Z", now), null);
  assert.equal(usernameLockedUntil(null, now), null);
});
test("unsafe links and bad usernames are rejected", () => {
  assert.equal(Link.safeParse({ platform: "x", url: "javascript:alert(1)" }).success, false);
  assert.equal(Link.safeParse({ platform: "Site", url: "https://example.com" }).success, true);
  assert.equal(Username.safeParse("no spaces").success, false);
});
