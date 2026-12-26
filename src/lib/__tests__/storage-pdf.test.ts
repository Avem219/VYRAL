import test from "node:test";
import assert from "node:assert/strict";
import { kindForMime, sniffMime } from "../storage";

test("PDF documents are accepted as file attachments", () => {
  const pdf = Buffer.from("%PDF-1.7\nVYRAL test document", "ascii");
  assert.equal(sniffMime(pdf, "application/pdf"), "application/pdf");
  assert.equal(kindForMime("application/pdf"), "file");
});

test("PDF signature cannot be uploaded under a different MIME category", () => {
  const pdf = Buffer.from("%PDF-1.7\nVYRAL test document", "ascii");
  assert.equal(sniffMime(pdf, "image/png"), null);
});
