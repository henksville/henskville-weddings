import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { buildMenuPdf, tallyOf, partiesOf } from "../src/lib/menu-pdf.ts";
import { MENU_PRESETS, sampleChoice } from "../src/lib/menu.ts";

const dir = new URL("../src/assets/fonts/", import.meta.url);
const fonts = {
  display: readFileSync(new URL("bodoni-moda-latin-400-normal.woff", dir)),
  serif: readFileSync(new URL("cormorant-garamond-latin-500-normal.woff", dir)),
  italic: readFileSync(new URL("cormorant-garamond-latin-400-italic.woff", dir)),
};
const menu = MENU_PRESETS.nigerian.menu;
const base = { couple: "Kim & Lee", when: "August 14–15, 2027", menu, generatedAt: "Dec 1, 2026, 3:04 PM" };
const person = (i, extra = {}) => ({ party: `p${Math.floor(i / 2)}`, name: `Guest ${i} Name${i}`, last: `Name${String(i).padStart(3, "0")}`, choice: sampleChoice(menu), note: null, ...extra });

test("tally counts each dish, including courses where guests pick several", () => {
  const people = [person(0), person(1), person(2, { choice: null })];
  const t = tallyOf(menu, people);
  assert.equal(t.guests, 3);
  assert.equal(t.chosen, 2);
  const pro = t.courses.find((c) => c.label === "Proteins");
  assert.equal(pro.picks, 4, "two guests x two proteins");
  assert.ok(pro.multi);
  const first = sampleChoice(menu).main[0];
  assert.equal(t.courses.find((c) => c.label.startsWith("Main")).items.find((x) => x.dish === first).count, 2);
});

test("parties stay together and are sorted by last name", () => {
  const ps = partiesOf([person(3, { party: "b", last: "Zulu" }), person(1, { party: "a", last: "Adeyemi" }), person(2, { party: "b", last: "Zulu" })]);
  assert.deepEqual(ps.map((p) => p.length), [1, 2]);
  assert.equal(ps[0][0].last, "Adeyemi");
});

test("guest list: 150 guests over several landscape pages, notes wrap, Yoruba letters don't break it", async () => {
  const people = Array.from({ length: 150 }, (_, i) => person(i));
  people[0] = { ...people[0], name: "Ọlábísí Adébáyọ̀ Ṣàngó", note: "Severe peanut allergy. Please keep all groundnut sauces and garnishes away from her plate, and let the server know before the meal is served. ".repeat(3) };
  people[5] = { ...people[5], choice: null };
  const bytes = await buildMenuPdf("guests", { ...base, people }, fonts);
  const pdf = await PDFDocument.load(bytes);
  assert.ok(pdf.getPageCount() >= 4, `pages: ${pdf.getPageCount()}`);
  const { width, height } = pdf.getPage(0).getSize();
  assert.ok(width > height, "landscape");
});

test("tally PDF is one portrait page for a normal menu; empty lists still make a PDF", async () => {
  const pdf = await PDFDocument.load(await buildMenuPdf("tally", { ...base, people: [person(0), person(1)] }, fonts));
  assert.equal(pdf.getPageCount(), 1);
  const { width, height } = pdf.getPage(0).getSize();
  assert.ok(height > width, "portrait");
  for (const kind of ["tally", "guests"]) {
    const empty = await PDFDocument.load(await buildMenuPdf(kind, { ...base, people: [] }, fonts));
    assert.equal(empty.getPageCount(), 1);
  }
});
