// The entry pass sent by email and text (QR check-in add-on): wording and timing. Pure, so it can be tested directly.
//   "pass"      once, right after a party says it is coming
//   "passfinal" once more, 24 hours before each QR event
import type { Brand } from "./templates.ts";
import { TZ } from "./tz.ts";

export type PassKind = "pass" | "passfinal";
export const isPassKind = (k: string): k is PassKind => k === "pass" || k === "passfinal";
export type PassEvent = { id: string; title: string; date: string; time: string };

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** Milliseconds since 1970 of an event's start, from the site's free text ("Friday, June 18, 2027" + "5:00 PM Central"). Null if unreadable. */
export function eventStartMs(date: string, time: string): number | null {
  const d = /([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/.exec(date ?? "");
  const t = /(\d{1,2})(?::(\d{2}))?\s*([AaPp])\.?[Mm]/.exec(time ?? "");
  if (!d || !t) return null;
  const month = MONTHS.findIndex((m) => m.startsWith(d[1].toLowerCase()) && d[1].length >= 3);
  const hour12 = Number(t[1]), minute = Number(t[2] ?? 0);
  if (month < 0 || hour12 < 1 || hour12 > 12 || minute > 59) return null;
  const hour = (hour12 % 12) + (/p/i.test(t[3]) ? 12 : 0);
  const guess = Date.UTC(Number(d[3]), month, Number(d[2]), hour, minute);
  const off = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "longOffset" }).formatToParts(new Date(guess)).find((p) => p.type === "timeZoneName")?.value ?? "GMT-06:00";
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(off);
  const offsetMin = m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : -360;
  return guess - offsetMin * 60000;
}

const HOUR = 3600_000;
const localHour = (ms: number) => Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date(ms)));

/** True from 24 hours before the event starts until it starts, and only between 8am and 9pm the wedding's local time so nobody is texted at night. */
export function finalReminderDue(startMs: number | null, nowMs: number): boolean {
  if (startMs === null || nowMs < startMs - 24 * HOUR || nowMs >= startMs) return false;
  const h = localHour(nowMs);
  return h >= 8 && h < 21;
}

/** base: the site address with no trailing slash, e.g. https://example.com. */
export const passLink = (base: string, code: string) => `${base}/pass/${code}`;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const plainTime = (t: string) => t.replace(/\s*(Central|Eastern|Mountain|Pacific|Arizona|Alaska|Hawaii)\s*$/i, "").trim();
const eventLine = (e: PassEvent) => `${e.title}: ${e.date}${e.time ? `, ${plainTime(e.time)}` : ""}`;

export function passSmsText(b: Brand, kind: PassKind, r: { firstNames: string; link: string; event?: PassEvent | null }): string {
  return kind === "pass"
    ? `${b.names}: ${r.firstNames}, thank you for replying! Here is your entry pass for the wedding. Keep it on your phone and show it at the door: ${r.link} Reply STOP to opt out.`
    : `${b.names}: ${r.firstNames}, see you tomorrow${r.event ? ` at ${r.event.title}${r.event.time ? ` (${plainTime(r.event.time)})` : ""}` : ""}! Your entry pass, to show at the door: ${r.link} Reply STOP to opt out.`;
}

/** The email, with the QR image shown inline (cid:entry-pass) and a link to the same pass for mail apps that hide images. */
export function passEmail(b: Brand, kind: PassKind, r: { firstNames: string; link: string; events: PassEvent[]; event?: PassEvent | null }) {
  const final = kind === "passfinal";
  const subject = final ? `Tomorrow: your entry pass${r.event ? ` for ${r.event.title}` : ""}` : `Your entry pass: ${b.names}`;
  const lead = final
    ? `We cannot wait to see you tomorrow${r.event ? ` at ${r.event.title}` : ""}! Here is your entry pass once more, so it is easy to find.`
    : "Thank you for replying! Here is your entry pass for the wedding. Please keep this email, or save the picture to your phone.";
  const shown = final && r.event ? [r.event] : r.events;
  const how = "Show this code at the door. One code covers everyone on your invitation, and it works once at each event. Please do not share it.";
  const text = `Dear ${r.firstNames},

${lead}
${shown.length ? `\n${shown.map(eventLine).join("\n")}\n` : ""}
Your entry pass: ${r.link}

${how}

With love,
${b.names}`;
  const c = b.colors;
  const html = `<div style="background:${c.bg};padding:32px 16px;font-family:Georgia,'Times New Roman',serif;color:${c.ink}">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid ${c.line};border-top:3px solid ${c.highlight};padding:32px 28px;text-align:center">
  <div style="letter-spacing:.3em;color:${c.accent};font-size:14px">${esc(b.monogram)}</div>
  <p style="letter-spacing:.28em;text-transform:uppercase;font-size:11px;color:${c.highlight};margin:18px 0 6px">${final ? "See you tomorrow" : "Your entry pass"}</p>
  <h1 style="font-weight:normal;font-size:28px;margin:0 0 18px">${esc(b.names)}</h1>
  <p style="font-size:17px;line-height:1.6;text-align:left">Dear ${esc(r.firstNames)},</p>
  <p style="font-size:17px;line-height:1.6;text-align:left">${esc(lead)}</p>
  ${shown.length ? `<p style="font-size:16px;line-height:1.6;text-align:left">${shown.map((e) => esc(eventLine(e))).join("<br>")}</p>` : ""}
  <div style="margin:22px auto;padding:14px;background:#ffffff;border:1px solid ${c.line};display:inline-block">
    <img src="cid:entry-pass" alt="Your entry pass QR code" width="260" height="260" style="display:block;width:260px;height:260px">
  </div>
  <p style="margin:6px 0 18px"><a href="${esc(r.link)}" style="display:inline-block;background:${c.primary};color:${c.bg};text-decoration:none;padding:14px 26px;letter-spacing:.2em;text-transform:uppercase;font-size:13px">Open my entry pass</a></p>
  <p style="font-size:15px;line-height:1.6;color:${c.muted}">${esc(how)}</p>
  <p style="font-size:17px;margin-top:22px">With love,<br>${esc(b.names)}</p>
  <p style="font-size:12px;color:${c.muted};margin-top:26px">${esc(b.when)} &middot; ${esc(b.where)} &middot; ${esc(b.domain)}</p>
</div></div>`;
  return { subject, text, html };
}
