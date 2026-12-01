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

test("entry pass messages: event start times, the 24-hour window, and wording", async () => {
  const { eventStartMs, finalReminderDue, passSmsText, passEmail, passLink } = await import("../src/lib/pass-messages.ts");
  // June 2027 is daylight time in Kansas City (UTC-5).
  assert.equal(new Date(eventStartMs("Saturday, June 19, 2027", "6:00 PM Central")).toISOString(), "2027-06-19T23:00:00.000Z");
  assert.equal(new Date(eventStartMs("Friday, June 18, 2027", "5:00 PM Central")).toISOString(), "2027-06-18T22:00:00.000Z");
  assert.equal(new Date(eventStartMs("Saturday, June 19, 2027", "11:30 AM")).toISOString(), "2027-06-19T16:30:00.000Z");
  assert.equal(new Date(eventStartMs("Saturday, June 19, 2027", "12:00 AM")).toISOString(), "2027-06-19T05:00:00.000Z");
  assert.equal(new Date(eventStartMs("Sat, Dec 4, 2027", "6 PM")).toISOString(), "2027-12-05T00:00:00.000Z", "winter is UTC-6");
  assert.equal(eventStartMs("To be announced", "6:00 PM"), null);
  assert.equal(eventStartMs("Saturday, June 19, 2027", "evening"), null);

  const start = eventStartMs("Saturday, June 19, 2027", "6:00 PM Central"); // 18:00 Central
  const at = (iso) => Date.parse(iso);
  assert.equal(finalReminderDue(start, at("2027-06-18T22:59:00Z")), false, "more than 24 hours before");
  assert.equal(finalReminderDue(start, at("2027-06-18T23:00:00Z")), true, "exactly 24 hours before (6pm Central)");
  assert.equal(finalReminderDue(start, at("2027-06-19T14:00:00Z")), true, "morning of the event");
  assert.equal(finalReminderDue(start, at("2027-06-19T23:00:00Z")), false, "once it has started");
  assert.equal(finalReminderDue(null, at("2027-06-19T14:00:00Z")), false, "unreadable time: never");
  const early = eventStartMs("Saturday, June 19, 2027", "9:00 AM");
  assert.equal(finalReminderDue(early, at("2027-06-19T03:00:00Z")), false, "10pm Central the night before waits for the morning");
  assert.equal(finalReminderDue(early, at("2027-06-19T13:30:00Z")), true, "8:30am Central, still before the event");

  const b = { names: "Amarachi & Henry", monogram: "A & H", when: "June 18-19, 2027", where: "Kansas City", domain: "example.com", adultsOnly: true, smsProgram: "x", colors: { bg: "#fff", accent: "#aaa", primary: "#333", highlight: "#800", ink: "#111", muted: "#666", line: "#ddd" } };
  const link = passLink("https://example.com", "abc.def");
  assert.equal(link, "https://example.com/pass/abc.def");
  const ev = { id: "e1", title: "The Reception", date: "Saturday, June 19, 2027", time: "6:00 PM Central" };
  const first = passSmsText(b, "pass", { firstNames: "Ada & Tobe", link });
  assert.match(first, /entry pass/); assert.ok(first.includes(link)); assert.match(first, /Reply STOP to opt out\.$/);
  assert.ok(first.length <= 320, "at most two text segments");
  const last = passSmsText(b, "passfinal", { firstNames: "Ada", link, event: ev });
  assert.match(last, /tomorrow at The Reception \(6:00 PM\)/); assert.match(last, /STOP/);
  const mail = passEmail(b, "pass", { firstNames: "Ada", link, events: [ev] });
  assert.match(mail.html, /cid:entry-pass/); assert.ok(mail.html.includes(link) && mail.text.includes(link));
  assert.ok(!/password/i.test(mail.text), "the pass email never carries the guest password");
  assert.match(passEmail(b, "passfinal", { firstNames: "Ada", link, events: [ev], event: ev }).subject, /Tomorrow: your entry pass for The Reception/);
});
