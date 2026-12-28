import { test } from "node:test";
import assert from "node:assert/strict";
import { sniffMime } from "../storage";

const webm = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
const mp4 = Buffer.from("\0\0\0\x18ftypisom", "latin1");

test("browser voice recordings are accepted as audio", () => {
  assert.equal(sniffMime(webm, "audio/webm"), "audio/webm");
  assert.equal(sniffMime(mp4, "audio/mp4"), "audio/mp4");
});
test("video uploads stay video and disguised files are rejected", () => {
  assert.equal(sniffMime(webm, "video/webm"), "video/webm");
  assert.equal(sniffMime(Buffer.from("%PDF-1.7"), "audio/webm"), null);
});
