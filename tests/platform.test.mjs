// Package rules and client settings: what each client gets, and what the couple can and cannot change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { featuresOf, hasFeature, packageOf, FEATURES, ADDON_ONLY } from "../src/lib/plans.ts";
import { DEFAULT_SETTINGS, cleanSettings, cleanImage, navItems, themeVars, withDefaults, THEME_PRESETS } from "../src/lib/settings-core.ts";

test("Essential (limited) has none of the Signature-only features", () => {
  const env = { HSK_PACKAGE: "limited" };
  assert.equal(packageOf(env), "limited");
  for (const f of Object.keys(FEATURES)) assert.equal(hasFeature(f, env), false, f);
});

test("Signature (full) has every feature except paid add-ons", () => {
  const env = { HSK_PACKAGE: "full" };
  for (const f of Object.keys(FEATURES)) assert.equal(hasFeature(f, env), !ADDON_ONLY.includes(f), f);
  assert.equal(hasFeature("checkin", env), true, "QR check-in is included in Signature");
  assert.equal(hasFeature("uploads", env), false, "guest photo sharing is a $250 add-on, even on Signature");
});

test("the add-ons work: guest photos on both packages, QR check-in on Essential", () => {
  assert.equal(hasFeature("uploads", { HSK_PACKAGE: "limited", HSK_ADDONS: "uploads" }), true);
  assert.equal(hasFeature("uploads", { HSK_PACKAGE: "full", HSK_ADDONS: "sms,uploads" }), true);
  assert.equal(hasFeature("checkin", { HSK_PACKAGE: "limited", HSK_ADDONS: "checkin" }), true);
  assert.equal(hasFeature("menu", { HSK_PACKAGE: "limited", HSK_ADDONS: "uploads" }), false);
});

test("a missing or unknown package is treated as the smaller one", () => {
  assert.equal(packageOf({}), "limited");
  assert.equal(packageOf({ HSK_PACKAGE: "FULL " }), "limited");
  assert.equal(featuresOf({}).size, 0);
});

test("add-ons switch on single features, and unknown add-ons are ignored", () => {
  const env = { HSK_PACKAGE: "limited", HSK_ADDONS: "cards, sms,teleport" };
  assert.deepEqual([...featuresOf(env)].sort(), ["cards", "sms"]);
  assert.equal(hasFeature("gifts", env), false);
});

test("a feature switched off for a client stays off, whatever the package or add-ons say", () => {
  const env = { HSK_PACKAGE: "full", HSK_ADDONS: "uploads", HSK_OFF: "gifts, uploads,teleport" };
  assert.equal(hasFeature("gifts", env), false);
  assert.equal(hasFeature("uploads", env), false);
  assert.equal(hasFeature("checkin", env), true, "other features are untouched");
  // The studio sends "none" for an empty list.
  assert.deepEqual([...featuresOf({ HSK_PACKAGE: "limited", HSK_ADDONS: "none", HSK_OFF: "none" })], []);
});

const input = (patch = {}) => ({ ...structuredClone(DEFAULT_SETTINGS), ...patch });

test("the couple can change their facts but not the look", () => {
  const raw = input({ couple: { ...DEFAULT_SETTINGS.couple, names: "Kim & Lee" } });
  raw.theme.colors.bg = "#000000";
  const r = cleanSettings(raw, DEFAULT_SETTINGS, false);
  assert.equal(r.settings.couple.names, "Kim & Lee");
  assert.deepEqual(r.settings.theme, DEFAULT_SETTINGS.theme, "theme kept as it was");
  const p = cleanSettings(raw, DEFAULT_SETTINGS, true);
  assert.equal(p.settings.theme.colors.bg, "#000000", "Henskville support can change it");
});

test("settings are validated", () => {
  assert.match(cleanSettings(input({ couple: { ...DEFAULT_SETTINGS.couple, names: " " } }), DEFAULT_SETTINGS, false).error, /names/);
  assert.match(cleanSettings(input({ domain: "not a domain" }), DEFAULT_SETTINGS, false).error, /domain/);
  assert.match(cleanSettings(input({ contactEmail: "nope" }), DEFAULT_SETTINGS, false).error, /email/);
  assert.equal(cleanSettings(input({ domain: "https://Kim-Lee.com/rsvp" }), DEFAULT_SETTINGS, false).settings.domain, "kim-lee.com");
  const bad = input();
  bad.theme.colors.bg = "red; } body { display:none";
  bad.theme.fonts = "comic";
  const r = cleanSettings(bad, DEFAULT_SETTINGS, true).settings;
  assert.equal(r.theme.colors.bg, DEFAULT_SETTINGS.theme.colors.bg, "colours must be #rrggbb, so they are safe in CSS");
  assert.equal(r.theme.fonts, DEFAULT_SETTINGS.theme.fonts);
});

test("theme images must be our own uploads", () => {
  assert.equal(cleanImage("/files/content/0b6c1c7e-1111-4222-8333-444455556666.jpg"), "/files/content/0b6c1c7e-1111-4222-8333-444455556666.jpg");
  assert.equal(cleanImage("https://evil.example/x.jpg"), "");
  assert.equal(cleanImage("/files/content/../../secrets"), "");
  assert.equal(cleanImage("/files/guests/a/b.jpg"), "", "guest uploads can't become public theme images");
});

test("theme presets produce CSS variables for every colour and font", () => {
  for (const p of Object.values(THEME_PRESETS)) {
    // The design direction adds its own --d-* settings (tests/directions.test.mjs); this is about colours and fonts.
    const v = Object.fromEntries(Object.entries(themeVars({ ...p, preset: "", images: DEFAULT_SETTINGS.theme.images })).filter(([k]) => !k.startsWith("--d-")));
    assert.equal(Object.keys(v).length, 11);
    assert.ok(Object.values(v).every((x) => /^(#[0-9a-f]{6}|var\(--f-[a-z]+\))$/.test(x)), JSON.stringify(v));
  }
});

test("couples can rename menu items and hide optional pages, but not the ones guests need", () => {
  const raw = { ...DEFAULT_SETTINGS, nav: {
    labels: { "/inner-circle": "  Bridal Party ", "/home": "Home", "/nope": "x", "/your-stay": "y".repeat(60) },
    hidden: ["/attire", "/reservation", "/nope"],
  } };
  const s = cleanSettings(raw, DEFAULT_SETTINGS, false).settings;
  assert.equal(s.nav.labels["/inner-circle"], "Bridal Party");
  assert.equal(s.nav.labels["/home"], undefined, "same as the standard name is not stored");
  assert.equal(s.nav.labels["/nope"], undefined);
  assert.equal(s.nav.labels["/your-stay"].length, 40);
  assert.deepEqual(s.nav.hidden, ["/attire"], "fixed pages can't be hidden");
  const items = navItems(s);
  assert.ok(items.some(([p, l]) => p === "/inner-circle" && l === "Bridal Party"));
  assert.ok(!items.some(([p]) => p === "/attire"));
  assert.ok(items.some(([p]) => p === "/reservation"));
  // Settings saved before this existed still give the standard menu.
  const old = { ...DEFAULT_SETTINGS }; delete old.nav;
  assert.equal(navItems(withDefaults(old)).length, 9);
});

test("meal change setting: only off, 90 or 120 days; older settings get 120", () => {
  assert.equal(DEFAULT_SETTINGS.mealChange.days, 120);
  assert.equal(withDefaults({}).mealChange.days, 120, "saved before the setting existed");
  for (const [given, want] of [[90, 90], [0, 0], [120, 120], [45, 120], ["90", 90], [undefined, 120]]) {
    const r = cleanSettings({ ...DEFAULT_SETTINGS, mealChange: { days: given } }, DEFAULT_SETTINGS, false);
    assert.equal(r.settings.mealChange.days, want, `days ${given}`);
  }
});
