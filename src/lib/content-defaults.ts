// The starting content for the guest pages: a fictional demo couple. Admins edit a copy in the database.
export type PartyMember = { id: string; name: string; role: string; photo: string };
/** chapter: which day/chapter the event belongs to (1, 2, 3...). restricted: only for guests on the restricted list. */
export type Venue = { id: string; chapter: number; title: string; date: string; time: string; name: string; address: string; restricted?: boolean };
export type Hotel = { id: string; name: string; address: string; link: string; note: string };
export type Todo = { id: string; title: string; when: string; address: string; link: string; note: string };
export type Palette = { title: string; colors: [string, string][] };
export type Pay = { handle: string; qr: string };
/** A chapter of the celebration, usually one day. Its events are the venues with the same number. */
export type Chapter = { n: number; dress: string; groups: Palette[]; board: string; image: string };
export type SiteContent = {
  home: { tagline: string };
  story: { title: string; intro: string[]; proposalTitle: string; proposal: string[]; closing: string[] };
  party: { bridesmaids: PartyMember[]; groomsmen: PartyMember[]; headings: [string, string] };
  venues: Venue[];
  chapters: Chapter[];
  traditions: { title: string; text: string[] };
  travel: { airport: string; airportAddress: string; notes: string };
  hotels: Hotel[];
  todo: Todo[];
  galleries: { story: string[]; celebration: string[] };
  gifts: { amazon: string; message: string; zelle: Pay; venmo: Pay; cashapp: Pay };
};

let n = 0;
const id = (p: string) => `${p}${++n}`;
const m = (name: string, role: string): PartyMember => ({ id: id("m"), name, role, photo: "" });

export const DEFAULT_CONTENT: SiteContent = {
  home: { tagline: "Two hearts, one story.\nCome celebrate with us." },
  story: {
    title: "How We Met",
    intro: [
      "This is where your love story goes. Tell guests how you met, your first date, and the moment you knew.",
      "Write it in your own words. A few short paragraphs read best on a phone.",
    ],
    proposalTitle: "The Proposal",
    proposal: ["Share how the question was popped, where it happened, and who was there to celebrate."],
    closing: ["We can't wait to celebrate the next chapter with the people who have loved us along the way."],
  },
  party: {
    bridesmaids: [m("Name to come", "Maid of Honor"), m("Name to come", "Bridesmaid"), m("Name to come", "Bridesmaid")],
    groomsmen: [m("Name to come", "Best Man"), m("Name to come", "Groomsman"), m("Name to come", "Groomsman")],
    headings: ["The Bridesmaids", "The Groomsmen"],
  },
  venues: [
    { id: id("v"), chapter: 1, title: "The Welcome Dinner", date: "Saturday, September 18, 2027", time: "6:00 PM", name: "The Magnolia Room", address: "200 Fayetteville St, Raleigh, NC 27601" },
    { id: id("v"), chapter: 2, title: "The Ceremony", date: "Sunday, September 19, 2027", time: "2:00 PM", name: "Oakwood Chapel", address: "500 N Person St, Raleigh, NC 27604", restricted: true },
    { id: id("v"), chapter: 2, title: "The Reception", date: "Sunday, September 19, 2027", time: "5:00 PM", name: "The Glenwood Ballroom", address: "300 Glenwood Ave, Raleigh, NC 27603" },
  ],
  chapters: [
    { n: 1, dress: "Cocktail attire", groups: [], board: "", image: "" },
    { n: 2, dress: "Formal attire", groups: [{ title: "Our colors", colors: [["Ivory", "#f5f1e8"], ["Merlot", "#5c1f26"], ["Olive", "#454a38"], ["Gold", "#a88b5a"]] }], board: "", image: "" },
  ],
  traditions: { title: "Our wedding customs", text: [] },
  travel: { airport: "Raleigh-Durham International Airport (RDU)", airportAddress: "2400 John Brantley Blvd, Morrisville, NC 27560", notes: "About 20 minutes to downtown Raleigh by car or rideshare." },
  hotels: [{ id: id("h"), name: "Downtown hotel (sample)", address: "Fayetteville St, Raleigh, NC", link: "", note: "Sample suggestion: the couple adds their room block here." }],
  todo: [
    { id: id("t"), title: "North Carolina Museum of Art", when: "Any day", address: "2110 Blue Ridge Rd, Raleigh, NC 27607", link: "", note: "Sample suggestion. Edit or remove in the admin page." },
    { id: id("t"), title: "Pullen Park", when: "Daytime", address: "520 Ashe Ave, Raleigh, NC 27606", link: "", note: "Sample suggestion. Edit or remove in the admin page." },
  ],
  galleries: { story: [], celebration: [] },
  gifts: {
    amazon: "",
    message: "Your presence is the greatest gift. If you would like to bless our new beginning, here are a few ways to do so.",
    zelle: { handle: "", qr: "" }, venmo: { handle: "", qr: "" }, cashapp: { handle: "", qr: "" },
  },
};

export const mapLink = (name: string, address: string) =>
  "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([name, address].filter(Boolean).join(" "));

/** The venues a guest may see: guests on the restricted list see everything; others don't see restricted events. */
export const venuesFor = (venues: Venue[], onList: boolean) => venues.filter((v) => onList || !v.restricted);

/** The chapters a guest sees, each with its events, in order. Chapters with no visible events are left out. */
export function chaptersFor(content: Pick<SiteContent, "venues" | "chapters">, onList: boolean) {
  const visible = venuesFor(content.venues, onList);
  const ns = [...new Set(visible.map((v) => Number(v.chapter) || 1))].sort((a, b) => a - b);
  return ns.map((num) => {
    const events = visible.filter((v) => (Number(v.chapter) || 1) === num);
    const info = content.chapters.find((c) => c.n === num) ?? { n: num, dress: "", groups: [], board: "", image: "" };
    return { ...info, n: num, events, title: chapterTitle(events), date: events[0]?.date ?? "" };
  });
}

/** "The Ceremony & Reception", from the event titles a guest can see that day. */
export function chapterTitle(events: Pick<Venue, "title">[]) {
  const t = events.map((e) => e.title.replace(/^the\s+/i, "").trim()).filter(Boolean);
  return t.length ? `The ${t.join(" & ")}` : "";
}

export const roman = (k: number) => ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII"][k] ?? String(k);
