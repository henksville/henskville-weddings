import { test } from "node:test";
import assert from "node:assert/strict";
import { wantsNotice, readPrefs, noticeEmail, dollars, NOTICE_KINDS } from "../src/lib/notify-core.ts";

const brand = { names: "A & H", monogram: "A & H", colors: { bg: "#fff", accent: "#a88", highlight: "#5c1f26", ink: "#222", muted: "#666", line: "#ddd" } };
const links = { admin: "https://x.test/admin/guests/1", settings: "https://x.test/admin/notifications" };

test("only owners and admins get notices, never planners or switched-off admins", () => {
  for (const k of NOTICE_KINDS) {
    assert.equal(wantsNotice({ role: "owner" }, k), true);
    assert.equal(wantsNotice({ role: "admin", notify: {} }, k), true); // nothing saved = everything on
    assert.equal(wantsNotice({ role: "planner" }, k), false);
    assert.equal(wantsNotice({ role: "admin", disabled: true }, k), false);
  }
});

test("each admin's own choices: single kinds and the master switch", () => {
  const a = { role: "owner", notify: { no: false, gift: true } };
  assert.equal(wantsNotice(a, "no"), false);
  assert.equal(wantsNotice(a, "yes"), true);
  assert.equal(wantsNotice(a, "gift"), true);
  assert.equal(wantsNotice({ role: "owner", notify: { off: true } }, "yes"), false);
  assert.equal(wantsNotice({ role: "owner", notify: null }, "yes"), true);
});

test("the settings form: ticked is on, unticked is off, master switch read", () => {
  const p = readPrefs((n) => ({ yes: "on", gift: "on" })[n]);
  assert.deepEqual(p, { off: false, yes: true, no: false, changed: false, gift: true });
  assert.equal(readPrefs((n) => (n === "off" ? "on" : undefined)).off, true);
});

test("emails: wording for each kind, escaping, and the opt-out link", () => {
  const yes = noticeEmail("yes", { party: "Okafor, Mr. Chidi", people: ["Chidi Okafor"], note: "<b>See you!</b>", meals: [{ name: "Chidi Okafor", lines: [["Main course", "Jollof"]] }] }, brand, links);
  assert.equal(yes.subject, "Okafor, Mr. Chidi is coming");
  assert.match(yes.text, /Main course: Jollof/);
  assert.match(yes.html, /&lt;b&gt;See you!&lt;\/b&gt;/);
  assert.doesNotMatch(yes.html, /<b>See you/);
  assert.match(yes.text, /notifications/);
  assert.equal(noticeEmail("no", { party: "Ntungane, Stacy" }, brand, links).subject, "Ntungane, Stacy is not coming");
  const ch = noticeEmail("changed", { party: "P", mealChanges: [{ name: "A", before: [["Main course", "Rice"]], after: [["Main course", "Beef"]] }] }, brand, links);
  assert.match(ch.text, /Before: Main course: Rice/);
  assert.match(ch.text, /Now: Main course: Beef/);
  const g = noticeEmail("gift", { amountCents: 15000, from: "Aunt Ada", note: "Congrats" }, brand, links);
  assert.equal(g.subject, "Gift received: $150 from Aunt Ada");
  assert.equal(dollars(2550), "$25.50");
  assert.match(noticeEmail("gift", { amountCents: 100, test: true }, brand, links).subject, /^\[Test\]/);
});
