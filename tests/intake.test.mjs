// The first-start handoff: a couple's intake from the business website becomes this site's settings and content.
import { test } from "node:test";
import assert from "node:assert/strict";
import { intakeToSettings, intakeToContent, parseDay, parseTime, zonedIso, dateRange, fontOf } from "../src/lib/intake-map.ts";
import { BLANK_INTAKE } from "../src/lib/intake-types.ts";
import { DEFAULT_SETTINGS, cleanSettings, withDefaults } from "../src/lib/settings-core.ts";
import { DEFAULT_CONTENT } from "../src/lib/content-defaults.ts";

const FULL = {
  ...structuredClone(BLANK_INTAKE),
  names: "Amaka & Henry", partner1: "Amaka Obi", partner2: "Henry Eze", weddingDate: "2027-06-12", city: "Houston, TX",
  domain: "amakaandhenry.com", adultsOnly: true, contact: "Couple@Example.test",
  palette: "custom", colors: { bg: "#fbf7f0", accent: "#c9a46a", highlight: "#7a1f3d", primary: "#2f4a3a" }, font: "romantic",
  events: [
    { id: "e2", day: 2, title: "The Ceremony", date: "Saturday, June 12, 2027", time: "2:00 PM", venue: "St Mary's", address: "1 Church St, Houston, TX", restricted: true },
    { id: "e3", day: 2, title: "The Reception", date: "2027-06-12", time: "18:30", venue: "The Grand Hall", address: "2 Main St, Houston, TX", restricted: false },
    { id: "e1", day: 1, title: "Traditional Wedding", date: "Friday, June 11, 2027", time: "4pm", venue: "Obi Family Home", address: "3 Oak Ln, Houston, TX", restricted: false },
  ],
  days: [
    { day: 1, dress: "Traditional attire", colors: [["Gold", "#C9A46A"], ["Wine", "#7a1f3d"], ["Bad", "nope"]] },
    { day: 2, dress: "Black tie", colors: [] },
  ],
  restricted: "Church ceremony", restrictedSeats: "120",
  tagline: "Forever starts here", howWeMet: "We met at a wedding.\n\nThen we met again.", proposalTitle: "The Question",
  proposal: "On a beach.", closing: "See you there.", traditions: "Igba nkwu.\n\nWhite wedding.",
  party: [
    { id: "p1", name: "Ngozi", role: "Maid of Honor", side: 1 }, { id: "p2", name: "Chidi", role: "Best Man", side: 2 },
    { id: "p3", name: "  ", role: "Groomsman", side: 2 },
  ],
  partyHeadings: ["Her Girls", "His Guys"],
  airport: "George Bush Intercontinental (IAH)", travelNotes: "Rent a car.",
  hotels: [{ id: "h1", name: "Hotel Zaza", address: "5701 Main St", link: "https://example.test/zaza", note: "Code AH27" }],
  todo: [{ id: "t1", title: "Museum District", note: "Free Thursdays", link: "" }],
  giftMessage: "Thank you!", registry: "https://www.amazon.com/wedding/registry/xyz", zelle: "amaka@example.test", venmo: "@henry", cashapp: "$henry",
  menuTitle: "Dinner", courses: [
    { id: "c1", label: "Main", options: "Jollof rice\nFried rice, Pounded yam", min: 1, max: 1 },
    { id: "c2", label: "Protein", options: "Goat, Chicken", min: 3, max: 2 },
    { id: "c3", label: "", options: "ignored", min: 0, max: 1 },
  ],
};

test("dates, times and offsets are read the way couples type them", () => {
  assert.deepEqual(parseDay("Saturday, September 18, 2027"), { y: 2027, m: 9, d: 18 });
  assert.deepEqual(parseDay("Sept 18 2027"), { y: 2027, m: 9, d: 18 });
  assert.deepEqual(parseDay("9/18/2027"), { y: 2027, m: 9, d: 18 });
  assert.equal(parseDay("February 30, 2027"), null);
  assert.equal(parseDay("sometime"), null);
  assert.deepEqual(parseTime("2:00 PM"), [14, 0]);
  assert.deepEqual(parseTime("12am"), [0, 0]);
  assert.deepEqual(parseTime("18:30"), [18, 30]);
  assert.equal(parseTime("evening"), null);
  assert.equal(zonedIso({ y: 2027, m: 1, d: 9 }, [18, 0], "America/Chicago"), "2027-01-09T18:00:00-06:00");
  assert.equal(zonedIso({ y: 2027, m: 7, d: 9 }, [18, 0], "America/New_York"), "2027-07-09T18:00:00-04:00");
  assert.equal(zonedIso({ y: 2027, m: 7, d: 9 }, [9, 0], "Asia/Kolkata"), "2027-07-09T09:00:00+05:30");
  assert.equal(dateRange({ y: 2027, m: 9, d: 30 }, { y: 2027, m: 10, d: 1 }), "September 30 – October 1, 2027");
  assert.equal(fontOf("Garden (Cormorant · EB Garamond · Parisienne)"), "garden");
  assert.equal(fontOf("Comic Sans"), DEFAULT_SETTINGS.theme.fonts);
});

test("a full intake fills in the settings", () => {
  const s = intakeToSettings(FULL, "full");
  assert.deepEqual(s.couple, { names: "Amaka & Henry", monogram: "A & H", partner1: "Amaka Obi", partner2: "Henry Eze", contact: "Amaka or Henry" });
  assert.equal(s.when, "June 11–12, 2027");
  assert.equal(s.firstEvent, "2027-06-11T16:00:00-05:00", "first event by date, Central daylight time");
  assert.equal(s.accessEnds, "2027-06-19");
  assert.equal(s.where, "Houston");
  assert.equal(s.cityState, "Houston, TX");
  assert.equal(s.domain, "amakaandhenry.com");
  assert.equal(s.contactEmail, "couple@example.test");
  assert.equal(s.adultsOnly, true);
  assert.equal(s.smsProgram, "Amaka & Henry Wedding Updates");
  assert.deepEqual(s.restricted, { enabled: true, name: "Church ceremony", limit: 120 });
  assert.equal(s.theme.fonts, "romantic");
  assert.equal(s.theme.colors.bg, "#fbf7f0");
  assert.equal(s.theme.colors.highlight, "#7a1f3d");
  for (const c of Object.values(s.theme.colors)) assert.match(c, /^#[0-9a-f]{6}$/);
  assert.equal(s.menu.enabled, true);
  assert.equal(s.menu.title, "Dinner");
  assert.deepEqual(s.menu.courses.map((c) => [c.label, c.options, c.min, c.max]),
    [["Main", ["Jollof rice", "Fried rice", "Pounded yam"], 1, 1], ["Protein", ["Goat", "Chicken"], 2, 2]]);
  // What the handoff saves is what the admin page would accept.
  assert.deepEqual(withDefaults(cleanSettings(s, s, true).settings), s);
  // In another time zone the same evening has a different offset.
  assert.equal(intakeToSettings(FULL, "full", "America/Los_Angeles").firstEvent, "2027-06-11T16:00:00-07:00");
});

test("Essential sites get no menu even if the couple filled one in", () => {
  assert.equal(intakeToSettings(FULL, "limited").menu.enabled, false);
});

test("a named theme that was not changed keeps its own shades", () => {
  const s = intakeToSettings({ ...FULL, palette: "sageBlush", colors: { bg: "#f7f4ef", accent: "#b89a7a", highlight: "#b5677a", primary: "#6f7f64" }, font: "" }, "full");
  assert.equal(s.theme.preset, "sageBlush");
  assert.equal(s.theme.colors.surface, "#e6ebe0");
  assert.equal(s.theme.fonts, DEFAULT_SETTINGS.theme.fonts);
});

test("a full intake fills in the content", () => {
  const c = intakeToContent(FULL);
  assert.equal(c.home.tagline, "Forever starts here");
  assert.deepEqual(c.story.intro, ["We met at a wedding.", "Then we met again."]);
  assert.equal(c.story.proposalTitle, "The Question");
  assert.deepEqual(c.story.proposal, ["On a beach."]);
  assert.deepEqual(c.story.closing, ["See you there."]);
  assert.deepEqual(c.traditions.text, ["Igba nkwu.", "White wedding."]);
  assert.deepEqual(c.party.bridesmaids.map((p) => [p.name, p.role]), [["Ngozi", "Maid of Honor"]]);
  assert.deepEqual(c.party.groomsmen.map((p) => [p.name, p.role]), [["Chidi", "Best Man"]]);
  assert.deepEqual(c.party.headings, ["Her Girls", "His Guys"]);
  assert.equal(c.venues.length, 3);
  const [cer, rec, trad] = c.venues;
  assert.deepEqual([cer.chapter, cer.title, cer.date, cer.time, cer.name, cer.restricted], [2, "The Ceremony", "Saturday, June 12, 2027", "2:00 PM", "St Mary's", true]);
  assert.deepEqual([rec.date, rec.time, rec.restricted], ["Saturday, June 12, 2027", "6:30 PM", undefined]);
  assert.deepEqual([trad.chapter, trad.time], [1, "4:00 PM"]);
  assert.deepEqual(c.chapters.map((x) => [x.n, x.dress]), [[1, "Traditional attire"], [2, "Black tie"]]);
  assert.deepEqual(c.chapters[0].groups, [{ title: "Our colors", colors: [["Gold", "#c9a46a"], ["Wine", "#7a1f3d"]] }]);
  assert.deepEqual(c.chapters[1].groups, []);
  assert.deepEqual(c.travel, { airport: "George Bush Intercontinental (IAH)", airportAddress: "", notes: "Rent a car." });
  assert.deepEqual(c.hotels, [{ id: "h1", name: "Hotel Zaza", address: "5701 Main St", link: "https://example.test/zaza", note: "Code AH27" }]);
  assert.deepEqual(c.todo, [{ id: "t1", title: "Museum District", when: "", address: "", link: "", note: "Free Thursdays" }]);
  assert.equal(c.gifts.amazon, "https://www.amazon.com/wedding/registry/xyz");
  assert.equal(c.gifts.message, "Thank you!");
  assert.deepEqual([c.gifts.zelle.handle, c.gifts.venmo.handle, c.gifts.cashapp.handle], ["amaka@example.test", "@henry", "$henry"]);
});

test("a mostly blank intake keeps the defaults", () => {
  const blank = { ...structuredClone(BLANK_INTAKE), weddingDate: "2027-10-02" };
  const s = intakeToSettings(blank, "full");
  assert.deepEqual(s.couple, DEFAULT_SETTINGS.couple);
  assert.equal(s.when, "October 2, 2027", "falls back to the wedding date");
  assert.equal(s.firstEvent, "2027-10-02T12:00:00-05:00");
  assert.equal(s.accessEnds, "2027-10-09");
  assert.equal(s.domain, DEFAULT_SETTINGS.domain);
  assert.equal(s.restricted.enabled, false);
  assert.equal(s.menu.enabled, false);
  assert.equal(s.theme.fonts, DEFAULT_SETTINGS.theme.fonts);

  const c = intakeToContent(blank);
  assert.deepEqual(c, DEFAULT_CONTENT);

  // Nothing at all: still a whole, valid settings object.
  const none = intakeToSettings(structuredClone(BLANK_INTAKE), "limited");
  assert.equal(none.when, DEFAULT_SETTINGS.when);
  assert.equal(none.firstEvent, DEFAULT_SETTINGS.firstEvent);
  assert.ok(cleanSettings(none, none, true).settings);
});

test("bad values from the intake do not break the settings", () => {
  const s = intakeToSettings({ ...structuredClone(BLANK_INTAKE), names: "A & B", domain: "not a domain", contact: "nope@", colors: { bg: "red" } }, "full");
  assert.equal(s.domain, DEFAULT_SETTINGS.domain);
  assert.equal(s.contactEmail, DEFAULT_SETTINGS.contactEmail);
  assert.match(s.theme.colors.bg, /^#[0-9a-f]{6}$/);
});

test("no sample names leak into the couple once the intake gives names", () => {
  const sample = [DEFAULT_SETTINGS.couple.names, DEFAULT_SETTINGS.couple.partner1, DEFAULT_SETTINGS.couple.partner2, "Ada", "Tobi"];
  for (const intake of [
    { ...structuredClone(BLANK_INTAKE), names: "Kim & Lee" },
    { ...structuredClone(BLANK_INTAKE), partner1: "Kim Okoro", partner2: "Lee Carter" },
  ]) {
    const s = intakeToSettings(intake, "full");
    const text = JSON.stringify([s.couple, s.smsProgram]);
    for (const n of sample) assert.ok(!text.includes(n), `${n} leaked: ${text}`);
    assert.equal(s.couple.names, "Kim & Lee");
    assert.equal(s.couple.monogram, "K & L");
    assert.equal(s.couple.contact, "Kim or Lee");
  }
});

test("the design direction the couple chose becomes the site's direction", () => {
  assert.equal(intakeToSettings({ ...FULL, direction: "heritage", palette: "jewelGold", font: "heritage" }, "full").theme.direction, "heritage");
  assert.equal(intakeToSettings(FULL, "full").theme.direction, "classic", "no choice stays Classic");
  assert.equal(intakeToSettings({ ...FULL, direction: "nope" }, "full").theme.direction, "classic", "an unknown id stays Classic");
});

test("a direction's suggested palette and font pass through unchanged when the couple keeps them", () => {
  const colors = { bg: "#f4f9fa", accent: "#7fb3c1", highlight: "#b0533a", primary: "#2a6f82" };
  const s = intakeToSettings({ ...FULL, direction: "coastal", palette: "seaGlass", font: "coastal", colors }, "full");
  assert.equal(s.theme.direction, "coastal");
  assert.equal(s.theme.preset, "seaGlass");
  assert.equal(s.theme.fonts, "coastal");
});
