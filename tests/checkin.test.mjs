import { test } from "node:test";
import assert from "node:assert/strict";
import { entryCode, readEntryCode, checkinVerdict } from "../src/lib/checkin.ts";

const key = Buffer.alloc(32, 7).toString("base64");
const other = Buffer.alloc(32, 8).toString("base64");
const pid = "aa4f5686-dd87-4a43-8ab0-cc7d5ac864ae";

test("entry codes: valid, replaced, forged and malformed", () => {
  const v1 = entryCode(pid, 1, key), v2 = entryCode(pid, 2, key);
  assert.match(v1, /^[0-9a-f-]{36}\.[A-Za-z0-9_-]{22}$/);
  assert.notEqual(v1, v2);
  assert.deepEqual(readEntryCode(v1, () => 1, key), { partyId: pid, current: true });
  assert.deepEqual(readEntryCode(v1, () => 2, key), { partyId: pid, current: false }, "re-issued: old code is recognised but not current");
  assert.equal(readEntryCode(v1, () => null, key), null, "unknown party");
  assert.equal(readEntryCode(entryCode(pid, 1, other), () => 1, key), null, "made with another site's key");
  assert.equal(readEntryCode(v1.slice(0, -1) + (v1.endsWith("A") ? "B" : "A"), () => 1, key), null, "tampered");
  assert.equal(readEntryCode("hello", () => 1, key), null);
});

const event = { id: "reception", title: "Reception", date: "Sat", time: "6 PM", restricted: false };
const church = { ...event, id: "church", title: "Church ceremony", restricted: true };
const people = [{ id: "m1", name: "Kwame Carter" }, { id: "m2", name: "Zoe Carter" }];
const when = (iso) => iso.slice(11, 16);
const base = { status: "attending", onList: true, current: true, listName: "Church ceremony", event, people, checkins: [], when };

test("door rules", () => {
  let v = checkinVerdict(base);
  assert.equal(v.ok, true); assert.equal(v.waiting, 2);
  v = checkinVerdict({ ...base, checkins: [{ member_id: "m1", event_id: "reception", checked_in_at: "2027-08-14T18:42:00Z", by_email: "ada@example.test" }] });
  assert.equal(v.ok, true, "partly in is fine"); assert.equal(v.waiting, 1); assert.equal(v.people[0].inAt, "18:42");
  v = checkinVerdict({ ...base, checkins: ["m1", "m2"].map((m) => ({ member_id: m, event_id: "reception", checked_in_at: "2027-08-14T18:42:00Z", by_email: "ada@example.test" })) });
  assert.equal(v.ok, false); assert.match(v.warnings[0].text, /Already used for Reception.*18:42 by ada/);
  v = checkinVerdict({ ...base, event: church, checkins: ["m1", "m2"].map((m) => ({ member_id: m, event_id: "reception", checked_in_at: "x", by_email: null })) });
  assert.equal(v.ok, true, "once per event: the reception check-in doesn't use up the church");
  assert.match(checkinVerdict({ ...base, event: church, onList: false }).warnings[0].text, /Not on the Church ceremony list/);
  assert.equal(checkinVerdict({ ...base, onList: false }).ok, true, "the list only matters at restricted events");
  assert.equal(checkinVerdict({ ...base, status: "declined" }).warnings[0].kind, "declined");
  assert.equal(checkinVerdict({ ...base, status: "pending" }).warnings[0].kind, "pending");
  assert.equal(checkinVerdict({ ...base, current: false }).warnings[0].kind, "replaced");
});
