// Invitation, reminder and update wording. Pure functions of the client's settings, so they can be tested directly.
import { fmtDue } from "./deadline.ts";
export type Kind = "invite" | "reminder";
export type Channel = "email" | "sms";

/** What the templates need to know about the couple (a slice of Settings). */
export type Brand = {
  names: string; monogram: string; when: string; where: string; domain: string; adultsOnly: boolean; smsProgram: string;
  colors: { bg: string; accent: string; primary: string; highlight: string; ink: string; muted: string; line: string };
};
/** events: the chapters this guest is invited to, e.g. [{ title: "The Ceremony & Reception", date: "Sunday, September 19, 2027" }]. */
/** due: their RSVP deadline as YYYY-MM-DD, shown as "Please reply by ...". */
/** passUrl: their wedding-day entry pass (QR check-in add-on), when an update includes it. */
export type Recipient = { firstNames: string; password: string; events?: { title: string; date: string }[]; due?: string | null; menu?: boolean; passUrl?: string };

export const MAX_REMINDERS = 5;
/** How many of each channel go out per drip (see the cron job and queueMessages/sendNow), roughly once a minute. */
export const DRIP_SIZE = 10;

/** How many emails/texts may go out an hour, admin's choice (Admin > Invitations > Sending rate). */
export const HOURLY_RATES = [50, 100] as const;
export type HourlyRate = (typeof HOURLY_RATES)[number];
export const DEFAULT_HOURLY_RATE: HourlyRate = 50;
export const cleanHourlyRate = (v: unknown): HourlyRate =>
  (HOURLY_RATES as readonly number[]).includes(Number(v)) ? (Number(v) as HourlyRate) : DEFAULT_HOURLY_RATE;

/** The email daily cap: Resend's free plan allows 100 a day; "unlimited" is for once it's upgraded to Pro or higher. */
export const DAILY_CAP_FREE = 100;
export type DailyCap = typeof DAILY_CAP_FREE | "unlimited";
export const DEFAULT_DAILY_CAP: DailyCap = DAILY_CAP_FREE;
export const cleanDailyCap = (v: unknown): DailyCap => (v === "unlimited" ? "unlimited" : DAILY_CAP_FREE);

export const ADULTS_ONLY = "Please note that our celebration is adults only. We kindly ask that no children attend any of the events.";

/** Swaps typographic characters (dashes, curly quotes) for plain ones, so a text isn't sent in the
 * Unicode encoding, which fits 70 characters per segment instead of 160 and costs twice as much. */
export const gsmSafe = (s: string) =>
  s.replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, "...").replace(/ /g, " ");

export function smsText(b: Brand, kind: Kind, r: Recipient): string {
  return gsmSafe(smsBody(b, kind, r));
}

function smsBody(b: Brand, kind: Kind, r: Recipient): string {
  const by = fmtDue(r.due, "short");
  const adults = b.adultsOnly ? " Adults only, no kids please." : "";
  return kind === "invite"
    ? `${b.names}: ${r.firstNames}, you're invited to our wedding, ${b.when} in ${b.where}!${adults} RSVP${by ? ` by ${by}` : ""} at ${b.domain} with your RSVP code: ${r.password}. Reply STOP to opt out.`
    : `${b.names}: Friendly reminder, ${r.firstNames}, we'd love your RSVP for our wedding${by ? ` by ${by}` : ""}. Reply at ${b.domain} using your RSVP code: ${r.password}. Reply STOP to opt out.`;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

/** "our welcome dinner on Saturday, September 18, and our ceremony & reception on Sunday, September 19, 2027" */
export function eventsSentence(events: { title: string; date: string }[]): string {
  const parts = events.map((e) => `our ${e.title.replace(/^the\s+/i, "").toLowerCase()} on ${e.date}`);
  return parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
}

function frame(b: Brand, inner: string, center = true) {
  const c = b.colors;
  return `<div style="background:${c.bg};padding:32px 16px;font-family:Georgia,'Times New Roman',serif;color:${c.ink}">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid ${c.line};border-top:3px solid ${c.highlight};padding:32px 28px${center ? ";text-align:center" : ""}">
  <div style="letter-spacing:.3em;color:${c.accent};font-size:14px;text-align:center">${esc(b.monogram)}</div>
  ${inner}
  <p style="font-size:12px;color:${c.muted};margin-top:26px;text-align:center">${esc(b.when)} &middot; ${esc(b.where)} &middot; ${esc(b.domain)}</p>
</div></div>`;
}

const pwBox = (b: Brand, pw: string) => `<div style="margin:26px 0;padding:18px;background:${b.colors.bg};border:1px solid ${b.colors.line};text-align:center">
    <div style="font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:${b.colors.muted}">Your personal password</div>
    <div style="font-size:26px;letter-spacing:.12em;margin-top:6px;font-family:Consolas,monospace"><b>${esc(pw)}</b></div>
  </div>`;

export function emailContent(b: Brand, kind: Kind, r: Recipient) {
  const invite = kind === "invite";
  const by = fmtDue(r.due);
  const subject = invite ? `You're invited: ${b.names}, ${b.when}`
    : by ? `Please RSVP by ${fmtDue(r.due, "short")}: ${b.names}` : `A gentle reminder to RSVP: ${b.names}`;
  const reply = by ? `Kindly reply by ${by}.` : "";
  const events = eventsSentence(r.events ?? []);
  const lead = invite
    ? `With joy in our hearts, we invite you to celebrate our wedding in ${b.where}${events ? `: ${events}` : `, ${b.when}`}.`
    : `We would love to know if you can celebrate with us in ${b.where}, ${b.when}. If you have not had a chance yet, please reply on our website.`;
  const how = `You will be asked to reply once for your whole invitation${r.menu ? ", and if you are coming, to choose your menu" : ""}.`;
  const text = `Dear ${r.firstNames},

${lead}
${b.adultsOnly ? `
${ADULTS_ONLY}
` : ""}${reply ? `
${reply}
` : ""}
Please reply on our wedding website:
https://${b.domain}
Your personal password: ${r.password}

${how}

With love,
${b.names}`;
  const c = b.colors;
  const html = frame(b, `
  <p style="letter-spacing:.28em;text-transform:uppercase;font-size:11px;color:${c.highlight};margin:18px 0 6px">${invite ? "You are invited" : "Kindly reply"}</p>
  <h1 style="font-weight:normal;font-size:30px;margin:0 0 18px">${esc(b.names)}</h1>
  <p style="font-size:17px;line-height:1.6;text-align:left">Dear ${esc(r.firstNames)},</p>
  <p style="font-size:17px;line-height:1.6;text-align:left">${esc(lead)}</p>
  ${b.adultsOnly ? `<p style="font-size:16px;line-height:1.5;margin:18px 0 0;padding:12px 14px;border-left:3px solid ${c.highlight};background:${c.bg};text-align:left"><b>Adults only.</b> We kindly ask that no children attend any of the events.</p>` : ""}
  ${reply ? `<p style="font-size:17px;line-height:1.6;margin:20px 0 0"><b>${esc(reply)}</b></p>` : ""}
  ${pwBox(b, r.password)}
  <a href="https://${esc(b.domain)}" style="display:inline-block;background:${c.primary};color:${c.bg};text-decoration:none;padding:14px 26px;letter-spacing:.2em;text-transform:uppercase;font-size:13px">Open my invitation</a>
  <p style="font-size:15px;line-height:1.6;color:${c.muted};margin-top:22px">${esc(how)}</p>
  <p style="font-size:17px;margin-top:22px">With love,<br>${esc(b.names)}</p>`);
  return { subject, text, html };
}

/** Number of text-message segments (GSM-7: 160, or 153 each when split). Non-GSM characters force 70/67. */
export function smsSegments(s: string): number {
  const gsm = /^[\x20-\x7E\n\r£¥èéùìòÇØøÅå_ÆæßÉ¡ÄÖÑÜ§¿äöñüà]*$/.test(s);
  const single = gsm ? 160 : 70, multi = gsm ? 153 : 67;
  return s.length <= single ? 1 : Math.ceil(s.length / multi);
}

// ---------- Update messages written by the couple ----------
export type UpdateContent = { subject: string; body: string; sms: string; includePassword: boolean; includePass?: boolean };
export const UPDATE_SMS_MAX = 320; // two text segments, including the sign-off below

/** {names} in a message becomes the guest's first names. */
const fill = (s: string, r: Recipient) => s.replace(/\{names\}/gi, r.firstNames);

export function updateSmsText(b: Brand, u: UpdateContent, r: Recipient): string {
  const pw = u.includePassword ? ` Your password: ${r.password} at ${b.domain}.` : "";
  const pass = u.includePass && r.passUrl ? ` Your entry pass: ${r.passUrl}` : "";
  return gsmSafe(`${b.names}: ${fill(u.sms.trim(), r)}${pw}${pass} Reply STOP to opt out.`);
}

export function updateEmail(b: Brand, u: UpdateContent, r: Recipient) {
  const body = fill(u.body.trim(), r);
  const paras = body.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  const pwText = u.includePassword ? `\n\nOur wedding website: https://${b.domain}\nYour personal password: ${r.password}` : "";
  const text = `Dear ${r.firstNames},\n\n${paras.join("\n\n")}${pwText}\n\nWith love,\n${b.names}`;
  const c = b.colors;
  const html = frame(b, `
  <p style="letter-spacing:.28em;text-transform:uppercase;font-size:11px;color:${c.highlight};margin:18px 0 18px;text-align:center">A note from ${esc(b.names)}</p>
  <p style="font-size:17px;line-height:1.6">Dear ${esc(r.firstNames)},</p>
  ${paras.map((x) => `<p style="font-size:17px;line-height:1.6">${esc(x).replace(/\n/g, "<br>")}</p>`).join("\n  ")}
  ${u.includePassword ? `${pwBox(b, r.password)}<p style="text-align:center"><a href="https://${esc(b.domain)}" style="color:${c.highlight}">${esc(b.domain)}</a></p>` : ""}
  ${u.includePass && r.passUrl ? `<p style="text-align:center;margin:26px 0 8px"><a href="${esc(r.passUrl)}" style="display:inline-block;background:${c.primary};color:#ffffff;text-decoration:none;padding:14px 26px;letter-spacing:.18em;text-transform:uppercase;font-size:12px">Open your entry pass</a></p><p style="text-align:center;font-size:13px;color:${c.muted}">One QR code for your whole party. Show it at the door; it works once at each event.</p>` : ""}
  <p style="font-size:17px;margin-top:22px">With love,<br>${esc(b.names)}</p>`, false);
  return { subject: fill(u.subject.trim(), r), text, html };
}

/** Problems with an update before it is queued, or null. */
export function updateError(b: Brand, u: UpdateContent, channels: Channel[]): string | null {
  if (channels.includes("email")) {
    if (!u.subject.trim()) return "Please write a subject for the email.";
    if (u.subject.length > 150) return "Please keep the subject under 150 characters.";
    if (!u.body.trim()) return "Please write the email message.";
    if (u.body.length > 5000) return "The email message is too long (5,000 characters at most).";
  }
  if (channels.includes("sms")) {
    if (!u.sms.trim()) return "Please write the text message.";
    const sample = updateSmsText(b, u, { firstNames: "Adaeze & Tobenna", password: "ADANWOS-ABCD" });
    if (sample.length > UPDATE_SMS_MAX) return `The text message is too long. Please shorten it by about ${sample.length - UPDATE_SMS_MAX} characters.`;
  }
  return null;
}
