import { test } from "node:test";
import assert from "node:assert/strict";
import { uploadError, uploadPath, PATH_RE, isVideoPath } from "../src/lib/upload-rules.ts";

const party = "11111111-2222-3333-4444-555555555555", id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

test("only photos and videos within size limits", () => {
  assert.equal(uploadError("image/jpeg", 5e6), null);
  assert.equal(uploadError("video/quicktime", 400e6), null);
  assert.match(uploadError("application/pdf", 1000), /photo/);
  assert.match(uploadError("image/png", 40 * 1024 * 1024), /30 MB/);
  assert.match(uploadError("video/mp4", 600 * 1024 * 1024), /500 MB/);
  assert.match(uploadError("image/jpeg", 0), /empty/);
});

test("uploads live in the guest's own folder and paths are strict", () => {
  const p = uploadPath(party, id, "video/quicktime");
  assert.equal(p, `guests/${party}/${id}.mov`);
  assert.equal(PATH_RE.exec(p)[1], party);
  assert.ok(isVideoPath(p));
  assert.ok(!PATH_RE.test(`guests/${party}/../../content/x.jpg`));
  assert.ok(!PATH_RE.test(`guests/${party}/${id}.exe`));
  assert.ok(!PATH_RE.test(`content/${id}.jpg`));
});
