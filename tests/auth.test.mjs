// Unit tests for the sign-in building blocks. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { base32Decode, base32Encode, hotp, verifyTotp, stepAt, otpauthUrl } from "../src/lib/totp.ts";
import { encrypt, decrypt, recoveryCode, normaliseRecovery, sixDigitCode, newToken, safeEqual } from "../src/lib/secure.ts";

// RFC 6238 appendix B test secret ("12345678901234567890"), SHA-1, 8 digits; we check the last 6.
const RFC = Buffer.from("12345678901234567890");

test("HOTP/TOTP match the RFC 6238 test vectors", () => {
  const vectors = [[59, "94287082"], [1111111109, "07081804"], [1234567890, "89005924"], [2000000000, "69279037"]];
  for (const [t, expected] of vectors) {
    assert.equal(hotp(RFC, Math.floor(t / 30), 8), expected);
  }
});

test("base32 round-trips", () => {
  assert.equal(base32Encode(RFC), "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.deepEqual(base32Decode("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"), RFC);
});

test("verifyTotp accepts current and neighbouring steps, rejects reuse and bad input", () => {
  const secret = base32Encode(RFC), now = 1_800_000_000_000, s = stepAt(now);
  const code = hotp(RFC, s);
  assert.equal(verifyTotp(secret, code, now), s);
  assert.equal(verifyTotp(secret, hotp(RFC, s - 1), now), s - 1);
  assert.equal(verifyTotp(secret, hotp(RFC, s - 3), now), null);
  assert.equal(verifyTotp(secret, code, now, s), null, "same code cannot be used twice");
  assert.equal(verifyTotp(secret, "12a456", now), null);
});

test("otpauth URL is well formed", () => {
  const u = otpauthUrl("ABC", "me@example.com", "Ada & Tobi");
  assert.match(u, /^otpauth:\/\/totp\/Ada%20%26%20Tobi%3Ame%40example\.com\?secret=ABC&issuer=Ada%20%26%20Tobi/);
});

test("encryption round-trips and detects tampering", () => {
  const key = Buffer.alloc(32, 1).toString("base64");
  const blob = encrypt("JBSWY3DPEHPK3PXP", key);
  assert.equal(decrypt(blob, key), "JBSWY3DPEHPK3PXP");
  const [iv, tag, enc] = blob.split(".");
  // Change the first character: the last one can carry unused padding bits and decode to the same bytes.
  const flipped = (enc[0] === "A" ? "B" : "A") + enc.slice(1);
  assert.throws(() => decrypt([iv, tag, flipped].join("."), key));
  assert.throws(() => encrypt("x", Buffer.alloc(16).toString("base64")));
});

test("codes and tokens have the expected shape", () => {
  assert.match(sixDigitCode(), /^\d{6}$/);
  assert.match(recoveryCode(), /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  assert.equal(normaliseRecovery(" ab12-cd34 "), "AB12CD34");
  assert.ok(newToken().length >= 43);
  assert.ok(safeEqual("abc", "abc"));
  assert.ok(!safeEqual("abc", "abd"));
  assert.ok(!safeEqual("abc", "abcd"));
});
