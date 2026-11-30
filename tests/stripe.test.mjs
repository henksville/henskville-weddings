import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { giftCents, formEncode, verifyStripeSignature, dollars } from "../src/lib/stripe-core.ts";

test("gift amounts", () => {
  assert.deepEqual(giftCents("100"), { cents: 10000 });
  assert.deepEqual(giftCents("$1,250.50"), { cents: 125050 });
  assert.match(giftCents("5").error, /smallest/);
  assert.match(giftCents("6000").error, /another way/);
  assert.match(giftCents("abc").error, /amount/);
  assert.match(giftCents("10.999").error, /amount/);
});

test("Stripe form encoding handles nested fields", () => {
  const s = formEncode({ mode: "payment", line_items: { 0: { quantity: 1, price_data: { unit_amount: 500 } } }, skip: undefined }).join("&");
  assert.equal(decodeURIComponent(s), "mode=payment&line_items[0][quantity]=1&line_items[0][price_data][unit_amount]=500");
});

test("webhook signatures: valid accepted, tampered, wrong secret or stale rejected", () => {
  const secret = "whsec_test", body = '{"type":"checkout.session.completed"}', t = 1_800_000_000;
  const sig = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  const header = `t=${t},v1=${sig}`;
  assert.ok(verifyStripeSignature(body, header, secret, t + 10));
  assert.ok(!verifyStripeSignature(body + " ", header, secret, t + 10));
  assert.ok(!verifyStripeSignature(body, header, "whsec_other", t + 10));
  assert.ok(!verifyStripeSignature(body, header, secret, t + 1000), "older than 5 minutes");
  assert.ok(!verifyStripeSignature(body, "garbage", secret, t));
});

test("dollar formatting", () => {
  assert.equal(dollars(10000), "$100");
  assert.equal(dollars(125050), "$1,250.50");
});
