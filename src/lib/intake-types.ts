// What a couple sends on the business website (theodunzes-designs) after paying their deposit: the "intake".
// A new client site fetches it once on first start and turns it into its own settings and content (intake-map.ts).
// KEEP IN STEP: these types must match theodunzes-designs/src/lib/projects.ts (Intake and its sub-types, BLANK_INTAKE).

export type IntakeEvent = { id: string; day: number; title: string; date: string; time: string; venue: string; address: string; restricted: boolean };
export type IntakeDay = { day: number; dress: string; colors: [string, string][] };
export type IntakePerson = { id: string; name: string; role: string; side: 1 | 2 };
export type IntakeHotel = { id: string; name: string; address: string; link: string; note: string };
export type IntakeTodo = { id: string; title: string; note: string; link: string };
export type IntakeCourse = { id: string; label: string; options: string; min: number; max: number };
/** `path` is where the file is in private storage (intake/<project>/<id>.<ext>); set by the server only. */
export type IntakeFile = { name: string; slot: string; size: number; path?: string };

export type Intake = {
  // Basics
  names: string; partner1: string; partner2: string; weddingDate: string; city: string; guestCount: string; domain: string;
  adultsOnly: boolean; contact: string; notes: string;
  // Look and feel
  direction: string; pinterest: string; palette: string; colors: { bg: string; accent: string; highlight: string; primary: string }; font: string; avoid: string;
  // Events, day by day
  events: IntakeEvent[]; days: IntakeDay[]; restricted: string; restrictedSeats: string;
  // Story
  tagline: string; howWeMet: string; proposalTitle: string; proposal: string; closing: string; traditions: string;
  // Bridal party
  party: IntakePerson[]; partyHeadings: [string, string];
  // Travel and stay
  airport: string; travelNotes: string; hotels: IntakeHotel[]; todo: IntakeTodo[];
  // Registry and gifts
  giftMessage: string; registry: string; zelle: string; venmo: string; cashapp: string;
  // Menu (Signature)
  menuTitle: string; courses: IntakeCourse[];
  // Files
  photos: IntakeFile[]; guestFile: IntakeFile | null; guestRows: number;
};

export const BLANK_INTAKE: Intake = {
  names: "", partner1: "", partner2: "", weddingDate: "", city: "", guestCount: "", domain: "", adultsOnly: false, contact: "", notes: "",
  direction: "", pinterest: "", palette: "", colors: { bg: "#f5f1e8", accent: "#a88b5a", highlight: "#5c1f26", primary: "#454a38" }, font: "", avoid: "",
  events: [], days: [], restricted: "", restrictedSeats: "",
  tagline: "", howWeMet: "", proposalTitle: "", proposal: "", closing: "", traditions: "",
  party: [], partyHeadings: ["The Bridesmaids", "The Groomsmen"],
  airport: "", travelNotes: "", hotels: [], todo: [],
  giftMessage: "", registry: "", zelle: "", venmo: "", cashapp: "",
  menuTitle: "Reception menu", courses: [],
  photos: [], guestFile: null, guestRows: 0,
};
