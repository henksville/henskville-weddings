import { test } from "node:test";
import assert from "node:assert/strict";
import { DAY, clampDays, cleanRetention, eraseDueMs, retentionPhase, retentionNoticeEmail, DEFAULT_RETENTION, NOTICE_DAYS } from "../src/lib/retention-core.ts";

const END = Date.parse("2027-06-26T23:59:59-05:00");

test("days are kept between 30 and 730, with 180 as the fallback", () => {
  assert.equal(clampDays(10), 30);
  assert.equal(clampDays(5000), 730);
  assert.equal(clampDays("90"), 90);
  assert.equal(clampDays("abc"), 180);
  assert.equal(clampDays(undefined), 180);
});

test("stored settings are cleaned and automatic erase starts off", () => {
  assert.deepEqual(DEFAULT_RETENTION, { auto: false, days: 180 });
  assert.equal(cleanRetention(null).auto, false);
  assert.equal(cleanRetention({ auto: "yes" }).auto, false); // only a real true counts
  const r = cleanRetention({ auto: true, days: 9999, noticeAt: -5, erasedAt: "x" });
  assert.deepEqual([r.auto, r.days, r.noticeAt, r.erasedAt], [true, 730, undefined, undefined]);
});

test("the erase date is the end of guest access plus the days", () => {
  assert.equal(eraseDueMs(END, 180), END + 180 * DAY);
});

test("nothing happens while automatic erase is off", () => {
  assert.equal(retentionPhase(END + 400 * DAY, END, { auto: false, days: 180 }), "off");
});

test("phases: early, notice, wait, erase", () => {
  const due = END + 180 * DAY;
  const st = { auto: true, days: 180 };
  assert.equal(retentionPhase(END, END, st), "early");
  assert.equal(retentionPhase(due - (NOTICE_DAYS + 1) * DAY, END, st), "early");
  assert.equal(retentionPhase(due - 29 * DAY, END, st), "notice_due");
  const noticeAt = due - 29 * DAY;
  assert.equal(retentionPhase(due - 10 * DAY, END, { ...st, noticeAt }), "notified");
  assert.equal(retentionPhase(due + 1, END, { ...st, noticeAt }), "erase_due");
});

test("the erase never runs sooner than 7 days after the email, even if switched on late", () => {
  const due = END + 180 * DAY;
  const now = due + 40 * DAY; // long past the date
  assert.equal(retentionPhase(now, END, { auto: true, days: 180 }), "notice_due");
  assert.equal(retentionPhase(now + 3 * DAY, END, { auto: true, days: 180, noticeAt: now }), "notified");
  assert.equal(retentionPhase(now + 7 * DAY, END, { auto: true, days: 180, noticeAt: now }), "erase_due");
});

test("after an erase the rule reports done until the date moves", () => {
  const due = END + 180 * DAY;
  const done = { auto: true, days: 180, noticeAt: due - 20 * DAY, erasedAt: due + DAY };
  assert.equal(retentionPhase(due + 5 * DAY, END, done), "done");
  assert.equal(retentionPhase(due + 5 * DAY, END, { ...done, days: 365 }), "early"); // a later date starts again
});

test("the notice email names the date, what is erased, what stays, and where to change it", () => {
  const m = retentionNoticeEmail(Date.parse("2027-12-23T12:00:00-06:00"), "https://x.test", "A & H");
  assert.match(m.subject, /December 23, 2027/);
  assert.match(m.text, /What will be erased/);
  assert.match(m.text, /What stays/);
  assert.match(m.text, /https:\/\/x\.test\/admin\/privacy/);
  assert.match(m.html, /Photos and videos guests shared/);
});
