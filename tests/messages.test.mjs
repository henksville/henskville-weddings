import { test } from "node:test";
import assert from "node:assert/strict";
import { smsText, emailContent, smsSegments, eventsSentence, DRIP_SIZE, HOURLY_RATES, DEFAULT_HOURLY_RATE, cleanHourlyRate, DAILY_CAP_FREE, cleanDailyCap, MAX_REMINDERS, updateEmail, updateSmsText, updateError, UPDATE_SMS_MAX } from "../src/lib/templates.ts";
import { DEFAULT_SETTINGS, brandOf, withDefaults } from "../src/lib/settings-core.ts";
import { DEFAULT_CONTENT, chaptersFor } from "../src/lib/content-defaults.ts";

const b = brandOf(DEFAULT_SETTINGS);
const adults = { ...b, adultsOnly: true };
const r = { firstNames: "Adaeze & Tobenna", password: "ADANWOS-ZGET" };
const events = (onList) => chaptersFor(DEFAULT_CONTENT, onList).map((c) => ({ title: c.title, date: c.date }));

test("limits", () => {
  assert.deepEqual(HOURLY_RATES, [50, 100]);
  assert.equal(DEFAULT_HOURLY_RATE, 50);
  assert.equal(DRIP_SIZE, 10);
  assert.equal(DAILY_CAP_FREE, 100);
  assert.equal(MAX_REMINDERS, 5);
});

test("hourly rate only accepts 50 or 100, else the default", () => {
  assert.equal(cleanHourlyRate(50), 50);
  assert.equal(cleanHourlyRate("100"), 100);
  assert.equal(cleanHourlyRate(9999), DEFAULT_HOURLY_RATE);
  assert.equal(cleanHourlyRate(undefined), DEFAULT_HOURLY_RATE);
});

test('daily cap is "unlimited" or the free-plan number, nothing else', () => {
  assert.equal(cleanDailyCap("unlimited"), "unlimited");
  assert.equal(cleanDailyCap(500), DAILY_CAP_FREE);
  assert.equal(cleanDailyCap(undefined), DAILY_CAP_FREE);
});

test("texts carry the couple's names, their site, the password and opt-out wording", () => {
  for (const kind of ["invite", "reminder"]) {
    const t = smsText(b, kind, r);
    assert.ok(t.startsWith(`${b.names}:`));
    assert.ok(t.includes(b.domain));
    assert.ok(t.includes("ADANWOS-ZGET"));
    assert.match(t, /Reply STOP to opt out\.$/);
    assert.ok(smsSegments(t) <= 2, `${kind} text should fit in two segments`);
  }
});

test("emails are personal, in the theme colours, and escape names safely", () => {
  const e = emailContent(b, "invite", { firstNames: "<b>Eve</b>", password: "EVEX-1234" });
  assert.match(e.subject, /invited/);
  assert.ok(e.html.includes("&lt;b&gt;Eve&lt;/b&gt;"));
  assert.ok(!e.html.includes("<b>Eve</b>"));
  assert.ok(e.text.includes("EVEX-1234") && e.html.includes("EVEX-1234"));
  assert.ok(e.html.includes(b.colors.highlight) && e.html.includes(b.colors.primary));
  assert.match(emailContent(b, "reminder", r).subject, /reminder/i);
  const xss = emailContent({ ...b, names: "<script>x</script>" }, "invite", r);
  assert.ok(!xss.html.includes("<script>"), "couple names are escaped too");
});

test("segment counting", () => {
  assert.equal(smsSegments("a".repeat(160)), 1);
  assert.equal(smsSegments("a".repeat(161)), 2);
  assert.equal(smsSegments("é".repeat(10)), 1);
  assert.equal(smsSegments("“quotes”".repeat(10)), 2, "curly quotes switch to the shorter limit");
});

test("only guests on the restricted list hear about the restricted event", () => {
  const all = emailContent(b, "invite", { ...r, events: events(true) }), some = emailContent(b, "invite", { ...r, events: events(false) });
  assert.match(all.text, /our ceremony & reception on Sunday, September 19, 2027/);
  assert.ok(!/ceremony/i.test(some.text) && !/ceremony/i.test(some.html), "no ceremony mention for everyone else");
  assert.match(some.text, /our welcome dinner on Saturday, September 18, 2027, and our reception on Sunday/);
  assert.equal(eventsSentence([]), "");
});

test("adults-only wording appears only when the couple turns it on", () => {
  for (const kind of ["invite", "reminder"]) {
    assert.doesNotMatch(emailContent(b, kind, r).text, /adults only/i);
    assert.match(emailContent(adults, kind, r).text, /adults only/i);
    assert.match(emailContent(adults, kind, r).html, /Adults only/);
  }
  assert.match(smsText(adults, "invite", r), /Adults only/);
  assert.doesNotMatch(smsText(b, "invite", r), /Adults only/);
  const longNames = { firstNames: "Chukwuemeka & Oluwaseun", password: "CHUKWUE-ABCD" };
  assert.ok(smsSegments(smsText(adults, "invite", longNames)) <= 2, "still two text segments with long names");
});

test("the menu sentence only appears when the couple has a menu", () => {
  assert.match(emailContent(b, "invite", { ...r, menu: true }).text, /choose your menu/);
  assert.doesNotMatch(emailContent(b, "invite", { ...r, menu: false }).text, /menu/);
});

test("nothing from the founder's own wedding is left in the templates", () => {
  const all = [
    ...["invite", "reminder"].flatMap((k) => { const e = emailContent(b, k, { ...r, events: events(true), menu: true }); return [e.subject, e.text, e.html, smsText(b, k, r)]; }),
  ].join("\n");
  assert.doesNotMatch(all, /Amarachi|Henry|Odunze|theodunzes|Kansas City, MO 64|Melrose|jollof|June 18/i);
});

test("updates: personal greeting, {names}, optional password, escaping and limits", () => {
  const u = { subject: "Time change for {names}", body: "The reception now starts at 7 PM.\n\nSee you <soon>!", sms: "Hi {names}, the reception now starts at 7 PM.", includePassword: false };
  const e = updateEmail(b, u, r);
  assert.equal(e.subject, "Time change for Adaeze & Tobenna");
  assert.match(e.text, /^Dear Adaeze & Tobenna,\n\nThe reception now starts at 7 PM\./);
  assert.match(e.text, new RegExp(`With love,\n${b.names}$`));
  assert.ok(!e.text.includes("ADANWOS-ZGET"), "no password unless asked");
  assert.ok(e.html.includes("&lt;soon&gt;") && !e.html.includes("<soon>"));
  const t = updateSmsText(b, u, r);
  assert.equal(t, `${b.names}: Hi Adaeze & Tobenna, the reception now starts at 7 PM. Reply STOP to opt out.`);
  const withPw = { ...u, includePassword: true };
  assert.ok(updateEmail(b, withPw, r).text.includes("ADANWOS-ZGET") && updateSmsText(b, withPw, r).includes("ADANWOS-ZGET"));
  assert.equal(updateError(b, u, ["email", "sms"]), null);
  assert.match(updateError(b, { ...u, subject: "" }, ["email"]), /subject/);
  assert.equal(updateError(b, { ...u, subject: "" }, ["sms"]), null, "email fields only matter when sending email");
  assert.match(updateError(b, { ...u, sms: "x".repeat(UPDATE_SMS_MAX) }, ["sms"]), /too long/);
});

test("saved settings missing newer fields are filled from the defaults", () => {
  const s = withDefaults({ couple: { names: "Kim & Lee" }, theme: { colors: { bg: "#ffffff" } } });
  assert.equal(s.couple.names, "Kim & Lee");
  assert.equal(s.couple.monogram, DEFAULT_SETTINGS.couple.monogram);
  assert.equal(s.theme.colors.bg, "#ffffff");
  assert.equal(s.theme.colors.ink, DEFAULT_SETTINGS.theme.colors.ink);
  assert.deepEqual(s.menu, DEFAULT_SETTINGS.menu);
});

// ---------- RSVP deadline and automatic reminders ----------
import { addDays, daysBetween, fmtDue, pastDue, remindersDueBy, reminderDates, REMINDER_DAYS_BEFORE, RSVP_WINDOW_DAYS } from "../src/lib/deadline.ts";

test("deadline: 60 days to reply and 7 reminders inside that window", () => {
  assert.equal(RSVP_WINDOW_DAYS, 60);
  assert.equal(REMINDER_DAYS_BEFORE.length, 7);
  assert.ok(REMINDER_DAYS_BEFORE.every((d) => d > 0 && d < 60), "every reminder falls after the invitation and before the deadline");
  assert.equal(addDays("2027-01-01", 60), "2027-03-02");
  assert.equal(daysBetween("2027-01-01", "2027-03-02"), 60);
  assert.equal(fmtDue("2027-03-02"), "Tuesday, March 2, 2027");
  assert.equal(fmtDue("2027-03-02", "short"), "Mar 2");
  assert.equal(fmtDue(null), "");
});

test("deadline: guests can reply on the day itself, not after", () => {
  assert.equal(pastDue("2027-03-02", "2027-03-02"), false);
  assert.equal(pastDue("2027-03-02", "2027-03-03"), true);
  assert.equal(pastDue(null, "2030-01-01"), false, "no deadline until they are invited");
});

test("deadline: reminders become due one by one", () => {
  const due = "2027-03-02";
  assert.equal(remindersDueBy(due, "2027-01-01"), 0, "none on the day of the invitation");
  assert.equal(remindersDueBy(due, reminderDates(due)[0]), 1);
  assert.equal(remindersDueBy(due, reminderDates(due)[6]), 7);
  assert.equal(remindersDueBy(due, due), 7);
  assert.deepEqual(reminderDates(due), [...reminderDates(due)].sort(), "in date order");
});

test("invitations and reminders state the reply-by date", () => {
  const r = { firstNames: "Adaeze", password: "ADANWOS-ABCD", due: "2027-03-02" };
  assert.match(emailContent(b, "invite", r).text, /Kindly reply by Tuesday, March 2, 2027\./);
  assert.match(emailContent(b, "reminder", r).subject, /RSVP by Mar 2/);
  assert.match(smsText(b, "invite", r), /RSVP by Mar 2 at/);
  assert.match(smsText(b, "reminder", r), /by Mar 2\./);
  assert.ok(smsText(b, "reminder", r).length <= 306, "reminder text fits in two segments");
  assert.doesNotMatch(emailContent(b, "invite", { ...r, due: null }).text, /Kindly reply by/);
});

import { scheduleFor, cleanWindow } from "../src/lib/deadline.ts";

test("deadline: 30-day invitations get 4 reminders inside 30 days", () => {
  assert.equal(scheduleFor(30).length, 4);
  assert.ok(scheduleFor(30).every((d) => d > 0 && d < 30));
  assert.equal(scheduleFor(60).length, 7);
  assert.equal(scheduleFor(null).length, 7, "older guests default to 60 days");
  assert.equal(cleanWindow("30"), 30);
  assert.equal(cleanWindow("99"), 60, "anything else falls back to 60");
  const due = "2027-03-31";
  assert.equal(remindersDueBy(due, "2027-03-01", 30), 0, "none on the day of the invitation");
  assert.equal(remindersDueBy(due, "2027-03-29", 30), 4);
  assert.equal(reminderDates(due, 30)[0], "2027-03-08", "first one a week after the invitation");
});
