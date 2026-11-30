// Guards the wording that SMS carriers and Twilio reviewers check for.
// Runs with Node's built-in test runner: `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../src/app/${p}`, import.meta.url), "utf8");
const sms = read("sms-terms/page.tsx");
const privacy = read("privacy/page.tsx");
const layout = read("layout.tsx");

test("SMS terms include opt-out, help, rates, frequency and carrier wording", () => {
  for (const phrase of ["STOP", "HELP", "Msg &amp; data rates may apply", "Message frequency varies", "not liable for delayed or undelivered messages"]) {
    assert.ok(sms.includes(phrase), `missing: ${phrase}`);
  }
});

test("privacy policy has the no-sharing statement for mobile opt-in data", () => {
  assert.match(privacy, /No mobile information will be shared with third parties or affiliates for marketing/);
  assert.match(privacy, /opt-in data and\s+consent; this information will not be shared with any third parties/);
});

test("every page links to the privacy policy and SMS terms", () => {
  assert.ok(layout.includes('href="/privacy"'));
  assert.ok(layout.includes('href="/sms-terms"'));
});

test("site stays out of search engines", () => {
  assert.match(layout, /robots:\s*\{\s*index:\s*false/);
});
