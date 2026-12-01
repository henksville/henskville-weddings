import { test } from "node:test";
import assert from "node:assert/strict";
import { makeGuestPassword, normaliseGuestPassword, normalisePhone, cleanEmail, parseCsv, rowsToParties, partyLabel, lastFirstLabel } from "../src/lib/guestcore.ts";
import { menuError, MENU_PRESETS, cleanMenu, courseRule, sampleChoice, choiceLines } from "../src/lib/menu.ts";
import { venuesFor, chaptersFor, chapterTitle, DEFAULT_CONTENT } from "../src/lib/content-defaults.ts";

const nigerian = MENU_PRESETS.nigerian.menu;
const ok = { app: ["Beef samosas"], main: ["Party jollof rice"], pro: ["Goat meat", "Fish"], side: ["Moi moi"] };

test("menu rules come from the client's courses: min and max per course", () => {
  assert.equal(menuError(nigerian, ok), null);
  assert.equal(menuError(nigerian, { ...ok, app: [], side: [] }), null, "appetizers and sides are optional");
  assert.match(menuError(nigerian, { ...ok, main: [] }), /main course/i);
  assert.match(menuError(nigerian, { ...ok, main: ["Pizza"] }), /main course/i);
  assert.match(menuError(nigerian, { ...ok, pro: ["Goat meat"] }), /proteins/i);
  assert.match(menuError(nigerian, { ...ok, pro: ["Goat meat", "Goat meat"] }), /proteins/i);
  assert.match(menuError(nigerian, { ...ok, pro: ["Goat meat", "Chicken", "Fish"] }), /proteins/i);
  assert.match(menuError(nigerian, { ...ok, side: ["Moi moi", "Fried plantain", "Plain efo riro", "Moi moi"] }), /sides/i);
  assert.match(menuError(nigerian, { ...ok, app: ["Caviar"] }), /appetizers/i);
  assert.match(menuError(nigerian, { ...ok, extra: ["x"] }), /incomplete/);
  assert.ok(menuError(nigerian, null));
  assert.equal(menuError(MENU_PRESETS.none.menu, null), null, "no menu, nothing to check");
  assert.equal(menuError(nigerian, sampleChoice(nigerian)), null, "the admin preview sample is valid");
});

test("menu wording and admin clean-up", () => {
  const [app, main, pro, side] = nigerian.courses;
  assert.equal(courseRule(main), "Choose one");
  assert.equal(courseRule(pro), "Choose exactly two");
  assert.equal(courseRule(side), "Choose up to three");
  assert.equal(courseRule(app), "Choose up to two");
  assert.deepEqual(choiceLines(nigerian, ok)[0], ["Appetizers", "Beef samosas"]);
  const r = cleanMenu({ enabled: true, title: "", courses: [{ label: "Main", options: ["Fish", " Fish ", "", "Beef"], min: 5, max: 9 }] });
  assert.deepEqual(r.menu.courses[0], { key: "main", label: "Main", options: ["Fish", "Beef"], min: 2, max: 2 });
  assert.equal(r.menu.title, "Reception menu");
  assert.match(cleanMenu({ enabled: true, courses: [{ label: "Main", options: [] }] }).error, /at least one option/);
  assert.match(cleanMenu({ enabled: true, courses: [{ label: "", options: ["a"] }] }).error, /name/);
  assert.equal(cleanMenu({ enabled: true, courses: [] }).menu.enabled, false, "a menu with no courses is off");
});

test("guest passwords use letters from the name plus a random code", () => {
  const pw = makeGuestPassword("Adaeze", "Nwosu");
  assert.match(pw, /^ADANWOS-[A-HJ-NP-Z2-9]{4}$/);
  assert.match(makeGuestPassword("Ọlá", "O'Neil"), /^OLAONEI-/);
  assert.match(makeGuestPassword("", ""), /^GUEST-/);
  assert.notEqual(makeGuestPassword("A", "B"), makeGuestPassword("A", "B"));
  assert.equal(normaliseGuestPassword(" adanwos - 7k4q "), "ADANWOS7K4Q");
});

test("phones and emails are cleaned", () => {
  assert.equal(normalisePhone("(816) 555-0100"), "+18165550100");
  assert.equal(normalisePhone("8165550100"), "+18165550100");
  assert.equal(normalisePhone("+1 (816) 555-0100"), "+18165550100");
  assert.equal(normalisePhone("+234 803 123 4567"), "+2348031234567");
  assert.equal(normalisePhone("555-01"), "");
  assert.equal(cleanEmail(" Ada@Example.COM "), "ada@example.com");
  assert.equal(cleanEmail("not-an-email"), "");
});

test("spreadsheet rows become parties with partners and children", () => {
  const csv = [
    "Total Definitely Invited,First Name,Last Name,Partner First Name,Partner Last Name,Relationship To Couple,Email Address,Phone Number,Street Address,City,State / Region,Zip / Postal Code,Child 1 First Name,Child 1 Last Name",
    '1,Ngozi,Eze,,,Unknown,ngozi@example.com,8165550100,"1 Main St, Apt 2",Kansas City,MO,64111,,',
    "2,Adaeze,Nwosu,Tobenna,,Unknown,,(816) 555-0101,,,,,,",
    "2,Kemi,Bello,,,Unknown,,,,,,,Tolu,",
    ",,,,,,,,,,,,,",
  ].join("\n");
  const { parties, skipped } = rowsToParties(parseCsv(csv));
  assert.equal(parties.length, 3);
  assert.equal(skipped, 0, "fully blank rows are dropped by the CSV reader");
  assert.deepEqual(parties[0].members, [{ first: "Ngozi", last: "Eze", title: "" }]);
  assert.equal(parties[0].email, "ngozi@example.com");
  assert.equal(parties[0].address, "1 Main St, Apt 2, Kansas City, MO 64111");
  assert.equal(parties[0].relationship, "", "'Unknown' is not kept");
  assert.deepEqual(parties[1].members.map((m) => m.last), ["Nwosu", "Nwosu"], "partner inherits last name");
  assert.equal(parties[1].phone, "+18165550101");
  assert.deepEqual(parties[2].members.map((m) => m.first), ["Kemi"], "children are not added as separate guests");
  assert.equal(rowsToParties(parseCsv(csv)).children, 1);
  assert.equal(partyLabel(parties[1].members), "Adaeze & Tobenna Nwosu");
  assert.equal(partyLabel([{ first: "A", last: "X" }, { first: "B", last: "Y" }]), "A X & B Y");
});

test("optional Ceremony and Text OK columns", () => {
  const withCol = rowsToParties(parseCsv("First Name,Last Name,Ceremony,Text OK\nA,One,Yes,yes\nB,Two,,\nC,Three,x,no\n")).parties;
  assert.deepEqual(withCol.map((p) => p.ceremony), [true, false, true]);
  assert.deepEqual(withCol.map((p) => p.smsOk), [true, false, false]);
  const without = rowsToParties(parseCsv("First Name,Last Name\nA,One\n")).parties;
  assert.equal(without[0].ceremony, null, "no column means: leave as it is");
  assert.equal(without[0].smsOk, null, "no column means: nobody agreed to texts yet");
});

test("guests not on the restricted list never get its venue, and chapters follow what they can see", () => {
  const c = DEFAULT_CONTENT;
  assert.deepEqual(venuesFor(c.venues, false).map((x) => x.title), ["The Welcome Dinner", "The Reception"]);
  assert.equal(venuesFor(c.venues, true).length, 3);
  assert.deepEqual(chaptersFor(c, true).map((x) => x.title), ["The Welcome Dinner", "The Ceremony & Reception"]);
  assert.deepEqual(chaptersFor(c, false).map((x) => x.title), ["The Welcome Dinner", "The Reception"]);
  assert.equal(chaptersFor(c, false)[1].dress, "Formal attire", "chapter details carry over");
  assert.equal(chapterTitle([]), "");
  const one = { ...c, venues: c.venues.filter((v) => v.chapter === 2 && v.restricted) };
  assert.deepEqual(chaptersFor(one, false), [], "a chapter with nothing visible disappears");
});

test("admin names put the last name first", () => {
  assert.equal(lastFirstLabel([{ first: "Ada", last: "Mensah" }]), "Mensah Ada");
  assert.equal(lastFirstLabel([{ first: "Adaeze", last: "Nwosu" }, { first: "Tobenna", last: "Nwosu" }]), "Nwosu Adaeze & Tobenna");
  assert.equal(lastFirstLabel([{ first: "Efua", last: "Mensah" }, { first: "Kofi", last: "Boateng" }]), "Mensah Efua & Boateng Kofi");
  assert.equal(lastFirstLabel([{ first: "Kemi", last: "" }]), "Kemi");
  assert.equal(lastFirstLabel([]), "");
});

test("mailing addresses: format, parse back, and validate", async () => {
  const { formatAddress, parseAddress, cleanAddress, addressError } = await import("../src/lib/address.ts");
  const a = { line1: "100 Main St", line2: "Apt 4", city: "Kansas City", state: "MO", zip: "64105", country: "United States" };
  assert.equal(formatAddress(a), "100 Main St\nApt 4\nKansas City, MO 64105");
  assert.deepEqual(parseAddress(formatAddress(a)), a);
  assert.deepEqual(parseAddress("100 Main St, Kansas City, MO 64105"), { ...a, line2: "" });
  assert.deepEqual(parseAddress("100 Main St, Kansas City, MO, 64105"), { ...a, line2: "" });
  const uk = { line1: "10 High St", line2: "", city: "London", state: "", zip: "SW1A 1AA", country: "United Kingdom" };
  assert.equal(formatAddress(uk), "10 High St\nLondon, SW1A 1AA\nUnited Kingdom");
  assert.equal(parseAddress("").line1, "");
  assert.equal(parseAddress("Just a street").line1, "Just a street");
  assert.equal(addressError(a), null);
  assert.match(addressError({ ...a, zip: "641" }), /ZIP/);
  assert.match(addressError({ ...a, line1: "" }), /street/);
  assert.equal(addressError({ ...uk }), null, "no US state or ZIP needed abroad");
  assert.equal(cleanAddress({ line1: "  1   Elm  ", country: "" }).country, "United States");
});

test("titles: shown before first names, kept out of the stored label, read from import", async () => {
  const { titled, cleanTitle, partyLabel, lastFirstLabel, rowsToParties } = await import("../src/lib/guestcore.ts");
  const ms = [{ title: "Dr.", first: "Adaeze", last: "Nwosu" }, { title: "Chief", first: "Tobenna", last: "Nwosu" }];
  assert.equal(titled(ms[0]), "Dr. Adaeze");
  assert.equal(titled({ first: "Kemi" }), "Kemi");
  assert.equal(cleanTitle("  Nze   "), "Nze");
  assert.equal(partyLabel(ms), "Adaeze & Tobenna Nwosu", "stored label has no titles, so re-imports still match");
  assert.equal(partyLabel(ms, true), "Dr. Adaeze & Chief Tobenna Nwosu");
  assert.equal(lastFirstLabel(ms), "Nwosu Dr. Adaeze & Chief Tobenna");
  const { parties } = rowsToParties([{ "Title": "Chief", "First Name": "Emeka", "Last Name": "Obi", "Partner Title": "Lolo", "Partner First Name": "Ify" }]);
  assert.deepEqual(parties[0].members, [{ first: "Emeka", last: "Obi", title: "Chief" }, { first: "Ify", last: "Obi", title: "Lolo" }]);
});

test("meal change window: once, until 120 or 90 days before the wedding", async () => {
  const { mealChangeWindow } = await import("../src/lib/deadline.ts");
  const wedding = "2027-08-14";
  assert.deepEqual(mealChangeWindow(120, wedding, "2026-12-01"), { open: true, until: "2027-04-16" });
  assert.deepEqual(mealChangeWindow(120, wedding, "2027-04-16"), { open: true, until: "2027-04-16" }, "still open on the cut-off day");
  assert.deepEqual(mealChangeWindow(120, wedding, "2027-04-17"), { open: false, until: "2027-04-16" });
  assert.deepEqual(mealChangeWindow(90, wedding, "2027-04-17"), { open: true, until: "2027-05-16" });
  assert.deepEqual(mealChangeWindow(0, wedding, "2026-12-01"), { open: false, until: null }, "off");
  assert.deepEqual(mealChangeWindow(120, "not a date", "2026-12-01"), { open: false, until: null });
  assert.deepEqual(mealChangeWindow(120, "2027-06-18", "2027-02-18"), { open: true, until: "2027-02-18" }, "theodunzes.com: Feb 18, 2027");
});
