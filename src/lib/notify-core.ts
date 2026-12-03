// Email notices to the site's owners and admins when guests reply or send a gift. Pure (no database, no email),
// so who gets what, and the wording, can be tested directly. Sending is in notify.ts.

export const NOTICE_KINDS = ["yes", "no", "changed", "gift"] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];
export const NOTICE_LABEL: Record<NoticeKind, string> = {
  yes: "A guest replies that they are coming",
  no: "A guest replies that they are not coming",
  changed: "A guest changes their reply (their meal choices)",
  gift: "A gift is received (card or bank payment)",
};

/** What an admin chose. Anything not saved counts as on, so new admins and new kinds start on. off = the master switch. */
export type NoticePrefs = Partial<Record<NoticeKind, boolean>> & { off?: boolean };

/** Only owners and admins get notices (never planners), and not admins whose access is switched off. */
export const noticeRole = (role: string) => role === "owner" || role === "admin";
export function wantsNotice(admin: { role: string; disabled?: boolean; notify?: unknown }, kind: NoticeKind): boolean {
  if (!noticeRole(admin.role) || admin.disabled) return false;
  const p = (admin.notify && typeof admin.notify === "object" ? admin.notify : {}) as NoticePrefs;
  return p.off !== true && p[kind] !== false;
}

/** Reads the settings form: a ticked box is on. The master "off" switch overrides the rest. */
export function readPrefs(get: (name: string) => unknown): NoticePrefs {
  const p: NoticePrefs = { off: get("off") === "on" };
  for (const k of NOTICE_KINDS) p[k] = get(k) === "on";
  return p;
}

export type NoticeData = {
  party?: string;                       // the party's name, e.g. "Okafor, Mr. Chidi"
  people?: string[];                    // who is in the party
  note?: string | null;                 // what the guest wrote
  meals?: { name: string; lines: [string, string][] }[];          // the meals chosen
  mealChanges?: { name: string; before: [string, string][]; after: [string, string][] }[];
  amountCents?: number; from?: string | null; test?: boolean;     // gifts
};
export type NoticeBrand = { names: string; monogram: string; colors: { bg: string; accent: string; highlight: string; ink: string; muted: string; line: string } };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
export const dollars = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const mealText = (lines: [string, string][]) => lines.map(([c, v]) => `${c}: ${v}`).join("; ");

export function noticeEmail(kind: NoticeKind, d: NoticeData, b: NoticeBrand, links: { admin: string; settings: string }) {
  const who = d.party || "A guest";
  const gift = kind === "gift";
  const subject = {
    yes: `${who} is coming`,
    no: `${who} is not coming`,
    changed: `${who} changed their meal choices`,
    gift: `${d.test ? "[Test] " : ""}Gift received${d.amountCents ? `: ${dollars(d.amountCents)}` : ""}${d.from ? ` from ${d.from}` : ""}`,
  }[kind];
  const lines: string[] = [];
  if (gift) {
    lines.push(`${d.test ? "A test gift" : "A gift"} of ${dollars(d.amountCents ?? 0)} was received${d.from ? ` from ${d.from}` : ""}.`);
  } else {
    lines.push(kind === "yes" ? `${who} replied that they are coming.` : kind === "no" ? `${who} replied that they are not coming.` : `${who} used their meal change.`);
    if (d.people?.length) lines.push(`In the party: ${d.people.join(", ")}`);
    if (kind === "yes") for (const m of d.meals ?? []) lines.push(`${m.name}: ${mealText(m.lines)}`);
    if (kind === "changed") for (const m of d.mealChanges ?? []) lines.push(`${m.name}`, `  Before: ${mealText(m.before) || "nothing"}`, `  Now: ${mealText(m.after) || "nothing"}`);
  }
  if (d.note) lines.push(`${gift ? "Their message" : "Their note"}: "${d.note}"`);
  const text = `${lines.join("\n")}\n\nSee it in the admin: ${links.admin}\n\nYou get this email because notifications are on for you. Change or turn them off: ${links.settings}`;
  const c = b.colors;
  const html = `<div style="background:${c.bg};padding:32px 16px;font-family:Georgia,serif;color:${c.ink}">
  <div style="max-width:480px;margin:0 auto;background:#fff;border:1px solid ${c.line};border-top:3px solid ${c.highlight};padding:28px">
    <div style="letter-spacing:.3em;color:${c.accent};text-align:center">${esc(b.monogram)}</div>
    <h1 style="font-weight:400;font-size:22px;text-align:center;margin:12px 0 20px">${esc(subject)}</h1>
    ${lines.map((l) => `<p style="line-height:1.5;margin:0 0 10px;white-space:pre-wrap">${esc(l)}</p>`).join("")}
    <p style="margin:20px 0 0"><a href="${esc(links.admin)}" style="color:${c.highlight}">Open the admin</a></p>
    <p style="color:${c.muted};font-size:13px;margin-top:24px">${esc(b.names)}. You get this because notifications are on for you. <a href="${esc(links.settings)}" style="color:${c.muted}">Change or turn them off</a>.</p>
  </div></div>`;
  return { subject, text, html };
}
