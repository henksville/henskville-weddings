// Pure guest logic (no framework imports) so it can be unit tested directly:
// menu rules, password format, phone clean-up, and reading the guest spreadsheet.
import { randomInt } from "node:crypto";
import { inflateRawSync } from "node:zlib";

export { menuError, sampleChoice, emptyChoice, choiceLines, courseRule, type MenuChoice, type MenuConfig, type Course } from "./menu.ts";
export { DEFAULT_TITLES, cleanTitle, titled, titleOptions } from "./titles.ts";
import { cleanTitle, titled } from "./titles.ts";
export { BLANK_ADDRESS, formatAddress, parseAddress, cleanAddress, addressError, type MailAddress } from "./address.ts";

// ---------- Guest passwords ----------
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L

/** e.g. Adaeze Nwosu -> ADANWOS-7K4Q (3 letters of first name, 4 of last, 4 random). */
export function makeGuestPassword(first: string, last: string): string {
  const L = (s: string) => s.normalize("NFD").replace(/[^A-Za-z]/g, "").toUpperCase();
  const f = L(first).slice(0, 3) || "GUE", l = L(last).slice(0, 4) || "ST";
  let code = "";
  for (let i = 0; i < 4; i++) code += CODE_CHARS[randomInt(0, CODE_CHARS.length)];
  return `${f}${l}-${code}`;
}

/** What guests type is compared without spaces, dashes or case. */
export const normaliseGuestPassword = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

// ---------- Contact details ----------
/** US-style numbers to +1XXXXXXXXXX; anything else kept as digits with +. Empty when unusable. */
export function normalisePhone(raw: string): string {
  const d = (raw || "").replace(/[^\d+]/g, "");
  const digits = d.replace(/\+/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  if (d.startsWith("+") && digits.length >= 8 && digits.length <= 15) return `+${digits}`;
  return "";
}

export const cleanEmail = (s: string) => {
  const e = (s || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : "";
};

// ---------- Reading the spreadsheet ----------
export type SheetRow = Record<string, string>;

export function parseCsv(text: string): SheetRow[] {
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((c) => c.trim()));
  if (!head) return [];
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.replace(/^﻿/, "").trim(), (r[i] ?? "").trim()])));
}

/** Minimal .xlsx reader: first worksheet, shared and inline strings, plain values. */
export function parseXlsx(buf: Buffer): SheetRow[] {
  const files = unzip(buf);
  const xml = (name: string) => files.get(name)?.toString("utf8") ?? "";
  const unesc = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  const shared = [...xml("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)]
    .map((m) => [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => unesc(t[1])).join(""));
  const sheetName = [...files.keys()].filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
  if (!sheetName) throw new Error("No worksheet found in this file.");
  const colIdx = (ref: string) => [...ref.replace(/\d+/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const grid: string[][] = [];
  for (const r of xml(sheetName).matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    for (const c of r[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const [, ref, attrs, inner = ""] = c;
      let v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? "";
      if (/t="s"/.test(attrs) && v !== "") v = shared[Number(v)] ?? "";
      else if (/t="inlineStr"/.test(attrs)) v = [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("");
      cells[colIdx(ref)] = unesc(v).trim();
    }
    grid.push(cells);
  }
  const [head, ...body] = grid;
  if (!head) return [];
  return body.filter((r) => r.some((c) => c)).map((r) => Object.fromEntries(head.map((h, i) => [String(h || "").trim(), r[i] ?? ""])));
}

function unzip(buf: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("This does not look like an .xlsx file.");
  let p = buf.readUInt32LE(eocd + 16);
  const n = buf.readUInt16LE(eocd + 10);
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    const lName = buf.readUInt16LE(local + 26), lExtra = buf.readUInt16LE(local + 28);
    const data = buf.subarray(local + 30 + lName + lExtra, local + 30 + lName + lExtra + csize);
    if (name.startsWith("xl/")) out.set(name, method === 0 ? Buffer.from(data) : inflateRawSync(data));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

// ---------- Spreadsheet rows -> parties ----------
export type ImportedParty = {
  members: { first: string; last: string; title: string }[];
  email: string; phone: string; address: string; relationship: string;
  /** On the restricted list (e.g. the church ceremony): true/false from a "Ceremony" or "Restricted" column, or null when the sheet has no such column. */
  ceremony: boolean | null;
  /** The couple confirms this guest agreed to texts: true/false from a "Text OK" column, or null when there is none. */
  smsOk: boolean | null;
};

const get = (r: SheetRow, ...names: string[]) => {
  for (const n of names) {
    const k = Object.keys(r).find((x) => x.toLowerCase() === n.toLowerCase());
    if (k && r[k]?.trim()) return r[k].trim();
  }
  return "";
};

/** Children are not added as separate guests; the spreadsheet's child columns are only counted, so the couple can see them. */
export function rowsToParties(rows: SheetRow[]): { parties: ImportedParty[]; skipped: number; children: number } {
  const parties: ImportedParty[] = []; let skipped = 0, children = 0;
  for (const r of rows) {
    const first = get(r, "First Name"), last = get(r, "Last Name");
    if (!first && !last) { skipped++; continue; }
    const members = [{ first, last, title: cleanTitle(get(r, "Title", "Prefix")) }];
    const pf = get(r, "Partner First Name");
    if (pf) members.push({ first: pf, last: get(r, "Partner Last Name") || last, title: cleanTitle(get(r, "Partner Title", "Partner Prefix")) });
    for (let i = 1; i <= 5; i++) if (get(r, `Child ${i} First Name`)) children++;
    const addr = [get(r, "Street Address"), get(r, "Street Address (line 2)"),
      [get(r, "City"), [get(r, "State / Region", "State"), get(r, "Zip / Postal Code", "Zip")].filter(Boolean).join(" ")].filter(Boolean).join(", "),
      get(r, "Country")].filter(Boolean).join(", ");
    const rel = get(r, "Relationship To Couple");
    const yes = (v: string | undefined) => /^(y|yes|true|1|x|invited|ok)$/i.test((v ?? "").trim());
    const cerKey = Object.keys(r).find((k) => /^(ceremony|church|church ceremony|restricted|restricted event)$/i.test(k.trim()));
    const ceremony = cerKey === undefined ? null : yes(r[cerKey]);
    const smsKey = Object.keys(r).find((k) => /^(text ok|texts ok|sms ok|text consent)$/i.test(k.trim()));
    const smsOk = smsKey === undefined ? null : yes(r[smsKey]);
    parties.push({
      members, email: cleanEmail(get(r, "Email Address", "Email")), phone: normalisePhone(get(r, "Phone Number", "Phone")),
      address: addr, relationship: rel && rel.toLowerCase() !== "unknown" ? rel : "", ceremony, smsOk,
    });
  }
  return { parties, skipped, children };
}

type Named = { first: string; last: string; title?: string | null };

/**
 * "Adaeze & Tobenna Nwosu". The plain form (no titles) is what is stored as the party label and used to spot
 * duplicates on import; withTitles gives "Dr. Adaeze & Chief Tobenna Nwosu" for cards and greetings.
 */
export const partyLabel = (members: Named[], withTitles = false) => {
  const f = (m: Named) => (withTitles ? titled(m) : m.first);
  if (members.length === 1) return `${f(members[0])} ${members[0].last}`.trim();
  const sameLast = members.every((m) => m.last === members[0].last);
  return sameLast
    ? `${members.map(f).join(" & ")} ${members[0].last}`.trim()
    : members.map((m) => `${f(m)} ${m.last}`.trim()).join(" & ");
};

/**
 * Admin-facing name with the family name first: "Mensah Ada", "Nwosu Adaeze & Tobenna",
 * or "Mensah Efua & Boateng Kofi" when the people in a party have different last names.
 */
export function lastFirstLabel(people: Named[]): string {
  const ps = people.filter((p) => p.first || p.last);
  if (!ps.length) return "";
  const one = (p: Named) => [p.last, titled(p)].filter(Boolean).join(" ");
  const sameLast = ps.every((p) => (p.last || "").toLowerCase() === (ps[0].last || "").toLowerCase());
  return sameLast && ps[0].last
    ? `${ps[0].last} ${ps.map(titled).filter(Boolean).join(" & ")}`
    : ps.map(one).join(" & ");
}

