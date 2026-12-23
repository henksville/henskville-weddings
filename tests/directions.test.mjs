import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { DIRECTIONS, DIRECTION_IDS, DEFAULT_DIRECTION, cleanDirection, directionVars, hasCrest } from "../src/lib/directions.ts";
import { DEFAULT_SETTINGS, FONT_PAIRS, THEME_PRESETS, brandOf, cleanSettings, paperColors, themeVars, withDefaults } from "../src/lib/settings-core.ts";

const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("Classic is the default, and adds only its artwork, so its shapes and fonts stay the defaults", () => {
  assert.equal(DEFAULT_DIRECTION, "classic");
  for (const k of Object.keys(directionVars("classic"))) assert.match(k, /^--d-(head|scene|nav|mono|dark-label)/, k);
  assert.equal(DEFAULT_SETTINGS.theme.direction, "classic");
});

test("an unknown or missing direction becomes Classic", () => {
  assert.equal(cleanDirection("nope"), "classic");
  assert.equal(cleanDirection(undefined), "classic");
  assert.equal(cleanDirection(42), "classic");
  assert.equal(cleanDirection("coastal"), "coastal");
  assert.equal(cleanDirection("nope", "coastal"), "coastal");
});

test("settings saved before directions existed load as Classic, and a saved direction is kept", () => {
  const old = withDefaults({ theme: { preset: "sageBlush", colors: DEFAULT_SETTINGS.theme.colors, fonts: "garden", images: DEFAULT_SETTINGS.theme.images } });
  assert.equal(old.theme.direction, "classic");
  assert.equal(withDefaults({ theme: { ...DEFAULT_SETTINGS.theme, direction: "coastal" } }).theme.direction, "coastal");
  assert.equal(withDefaults({ theme: { ...DEFAULT_SETTINGS.theme, direction: "garbage" } }).theme.direction, "classic");
});

test("only the look-and-feel owner can change the direction", () => {
  const raw = { ...DEFAULT_SETTINGS, theme: { ...DEFAULT_SETTINGS.theme, direction: "coastal" } };
  assert.equal(cleanSettings(raw, DEFAULT_SETTINGS, true).settings.theme.direction, "coastal");
  assert.equal(cleanSettings(raw, DEFAULT_SETTINGS, false).settings.theme.direction, "classic");
  const bad = { ...DEFAULT_SETTINGS, theme: { ...DEFAULT_SETTINGS.theme, direction: "x" } };
  assert.equal(cleanSettings(bad, DEFAULT_SETTINGS, true).settings.theme.direction, "classic");
});

test("a direction writes only its own variables, and Coastal writes the ones the pages read", () => {
  for (const id of DIRECTION_IDS) for (const k of Object.keys(DIRECTIONS[id].vars)) assert.match(k, /^--(d-|c-dark$|c-on-dark$|c-light-text$)/, `${id}: ${k}`);
  const v = themeVars({ ...DEFAULT_SETTINGS.theme, direction: "coastal" });
  assert.equal(v["--d-btn-radius"], "999px");
  assert.match(v["--d-line-mask"], /^url\("data:image\/svg\+xml,/);
});

test("every direction's suggested palette and fonts exist and are readable", () => {
  for (const id of DIRECTION_IDS) {
    const p = DIRECTIONS[id].preset;
    if (!p) continue;
    assert.ok(THEME_PRESETS[p], `${id} preset ${p}`);
    const c = THEME_PRESETS[p].colors;
    assert.ok(THEME_PRESETS[p].fonts in FONT_PAIRS);
    assert.ok(contrast(c.ink, c.bg) >= 4.5, `${p}: text on background`);
    assert.ok(contrast(c.muted, c.bg) >= 4.5, `${p}: soft text on background`);
    assert.ok(contrast(c.bg, c.primary) >= 4.5, `${p}: button text`);
    assert.ok(contrast(c.highlight, c.bg) >= 4.5, `${p}: highlight text on background`);
    const card = DIRECTIONS[id].vars["--d-card"] ?? "#ffffff";
    assert.ok(contrast(c.highlight, card) >= 4.5, `${p}: highlight text on cards`);
    assert.ok(contrast(c.ink, card) >= 4.5, `${p}: text on cards`);
    assert.ok(contrast(c.muted, card) >= 4.5, `${p}: soft text on cards`);
  }
});

test("Heritage writes its pattern band, and a couple's own tile replaces the built-in pattern", () => {
  const v = themeVars({ ...DEFAULT_SETTINGS.theme, direction: "heritage" });
  assert.equal(v["--d-band-display"], "block");
  assert.equal(v["--d-h-case"], "uppercase");
  assert.match(v["--d-pattern"], /^repeating-linear-gradient/);
  const own = themeVars({ ...DEFAULT_SETTINGS.theme, direction: "heritage", images: { ...DEFAULT_SETTINGS.theme.images, pattern: "/files/content/tile.png" } });
  assert.match(own["--d-pattern"], /^url\("\/files\/content\/tile\.png"\)/);
  assert.match(own["--d-cloth"], /^url\("\/files\/content\/tile\.png"\)/);
  assert.equal(v["--d-cloth"], undefined);
  // The tile never leaks into other directions.
  const other = themeVars({ ...DEFAULT_SETTINGS.theme, direction: "coastal", images: { ...DEFAULT_SETTINGS.theme.images, pattern: "/files/content/tile.png" } });
  assert.equal(other["--d-pattern"], undefined);
});

test("every direction chooses a known opening", () => {
  for (const id of DIRECTION_IDS) assert.ok(["envelope", "wave", "band", "split", "rise", "arch", "curtain", "stamp", "ribbon", "drapes", "doors"].includes(DIRECTIONS[id].opening), id);
  assert.equal(DIRECTIONS.classic.opening, "envelope");
  assert.equal(DIRECTIONS.coastal.opening, "wave");
  assert.equal(new Set(DIRECTION_IDS.map((id) => DIRECTIONS[id].opening)).size, DIRECTION_IDS.length, "each direction has its own opening");
  assert.equal(DIRECTIONS.heritage.opening, "band");
});

test("Garden arches the photo frames, rounds the cards and italicises headings", () => {
  const v = themeVars({ ...DEFAULT_SETTINGS.theme, direction: "garden" });
  assert.equal(v["--d-h-style"], "italic");
  assert.match(v["--d-pic-radius"], /^999px 999px/);
  assert.equal(DIRECTIONS.garden.opening, "split");
  assert.equal(DIRECTIONS.garden.preset, "gardenSage");
});

test("Romantic sets script headings and a flower mark, and Classic keeps the display font", () => {
  const v = themeVars({ ...DEFAULT_SETTINGS.theme, direction: "romantic" });
  assert.match(v["--d-h-font"], /font-script/);
  assert.match(v["--d-mark-shadow"], /--c-accent/);
  assert.equal(DIRECTIONS.romantic.opening, "rise");
  assert.equal(directionVars("classic")["--d-h-font"], undefined);
});

test("Boho arches the frames, adds a paper grain and uses wavy dividers; Classic has no grain", () => {
  const v = themeVars({ ...DEFAULT_SETTINGS.theme, direction: "boho" });
  assert.match(v["--d-grain"], /^url\("data:image\/svg\+xml,/);
  assert.match(v["--d-line-mask"], /^url\(/);
  assert.equal(DIRECTIONS.boho.opening, "arch");
  assert.equal(directionVars("classic")["--d-grain"], undefined);
});

test("Noir swaps every light-page assumption: dark cards, light text on dark panels, dark form controls", () => {
  const v = themeVars({ ...DEFAULT_SETTINGS.theme, direction: "noir" });
  assert.equal(v["--d-card"], "#1b1814");
  assert.equal(v["--d-scheme"], "dark");
  assert.equal(v["--c-on-dark"], "var(--c-ink)");
  assert.equal(DIRECTIONS.noir.opening, "curtain");
  // Classic and the light directions keep white cards (nothing written).
  assert.equal(directionVars("classic")["--d-card"], undefined);
  assert.equal(directionVars("coastal")["--d-card"], undefined);
});

test("the three royal directions each have their own palette, opening and artwork, and share the royal fonts", () => {
  const want = { royalBurgundy: "ribbon", royalPurple: "drapes", royalEmerald: "doors" };
  for (const [id, opening] of Object.entries(want)) {
    assert.equal(DIRECTIONS[id].opening, opening);
    assert.equal(DIRECTIONS[id].preset, id);
    assert.equal(THEME_PRESETS[id].fonts, "royal");
    assert.equal(themeVars({ ...DEFAULT_SETTINGS.theme, direction: id })["--d-btn-radius"], "999px");
    assert.ok(existsSync(new URL(`../public/royal/palace-${id.slice(5).toLowerCase()}.webp`, import.meta.url)), id);
  }
  assert.ok(existsSync(new URL("../public/royal/seal-gold.webp", import.meta.url)));
});

test("the eight illustrated designs each have all their own artwork", () => {
  for (const id of DIRECTION_IDS.filter((id) => !id.startsWith("royal"))) {
    const covers = id === "classic" ? ["front", "flap"] : id === "garden" || id === "boho" ? ["cover", "frame"] : ["cover"];
    for (const part of ["scene", "head-left", "head-right", "side-left", "side-right", "middle", ...covers]) assert.ok(existsSync(new URL(`../public/looks/${id}/${part}.webp`, import.meta.url)), `${id}/${part}`);
    assert.match(directionVars(id)["--d-scene-art"], new RegExp(`/looks/${id}/`));
  }
});

test("Royal Crest shows the crest and stamps it on opening; no other direction shows a crest", () => {
  assert.equal(hasCrest("crest"), true);
  for (const id of DIRECTION_IDS) if (id !== "crest") assert.equal(hasCrest(id), false, id);
  assert.equal(DIRECTIONS.crest.opening, "stamp");
  assert.equal(hasCrest(undefined), false);
});

test("emails and menu PDFs are readable on white with every palette, and light palettes are used unchanged", () => {
  const designs = new Set(DIRECTION_IDS.map((id) => DIRECTIONS[id].preset ?? DEFAULT_SETTINGS.theme.preset));
  for (const [id, p] of Object.entries(THEME_PRESETS)) {
    const c = paperColors(p.colors);
    for (const k of ["ink", "muted"]) assert.ok(contrast(c[k], "#ffffff") >= 4.5, `${id}: ${k} on white`);
    // Headings, links and buttons, for the palettes the designs use.
    if (designs.has(id)) for (const k of ["highlight", "primary"]) assert.ok(contrast(c[k], "#ffffff") >= 4.5, `${id}: ${k} on white`);
    if (id !== "noirGold") assert.equal(c, p.colors, id);
  }
  const noir = { ...DEFAULT_SETTINGS, theme: { ...DEFAULT_SETTINGS.theme, direction: "noir", colors: THEME_PRESETS.noirGold.colors } };
  assert.notEqual(brandOf(noir).colors.ink, noir.theme.colors.ink);
});
