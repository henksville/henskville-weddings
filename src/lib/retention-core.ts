// Data retention: how long guest personal data is kept after the wedding, and what happens when. Pure (no database,
// no clock of its own), so the rules can be tested directly. The work itself is in retention.ts.
//
// The rule: guest personal data is erased a set number of days after guest access ends (Admin > Settings). It is
// OFF until an owner turns it on. An owner is emailed 30 days before, and the erase only runs at least 7 days after
// that email, so nobody is surprised.

export const DAY = 86_400_000;
export const NOTICE_DAYS = 30;       // owners are emailed this long before the erase date
export const MIN_NOTICE_GAP_DAYS = 7; // and the erase never runs sooner than this after the email
export const MIN_DAYS = 30, MAX_DAYS = 730, DEFAULT_DAYS = 180;

export type RetentionState = {
  auto: boolean;        // erase automatically on the date
  days: number;         // days after guest access ends
  noticeAt?: number;    // when the owners were emailed (ms)
  erasedAt?: number;    // when guest data was last erased (ms)
};
export const DEFAULT_RETENTION: RetentionState = { auto: false, days: DEFAULT_DAYS };

export const clampDays = (n: unknown): number => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.max(MIN_DAYS, Math.min(MAX_DAYS, v)) : DEFAULT_DAYS;
};

/** Reads what is stored, ignoring anything that does not make sense. */
export function cleanRetention(raw: unknown): RetentionState {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const ms = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : undefined);
  return { auto: r.auto === true, days: r.days === undefined ? DEFAULT_DAYS : clampDays(r.days), noticeAt: ms(r.noticeAt), erasedAt: ms(r.erasedAt) };
}

/** When the erase is due: the end of guest access plus the chosen days. */
export const eraseDueMs = (accessEndsMs: number, days: number) => accessEndsMs + clampDays(days) * DAY;

export type Phase = "off" | "done" | "early" | "notice_due" | "notified" | "erase_due";

/**
 * Where things stand. off: automatic erase is not switched on. done: already erased. early: more than 30 days away.
 * notice_due: send the owners' email. notified: email sent, waiting for the date. erase_due: go ahead and erase.
 */
export function retentionPhase(nowMs: number, accessEndsMs: number, st: RetentionState): Phase {
  if (st.erasedAt && st.erasedAt >= eraseDueMs(accessEndsMs, st.days)) return "done";
  if (!st.auto) return "off";
  const due = eraseDueMs(accessEndsMs, st.days);
  if (nowMs < due - NOTICE_DAYS * DAY) return "early";
  if (!st.noticeAt) return "notice_due";
  if (nowMs >= due && nowMs >= st.noticeAt + MIN_NOTICE_GAP_DAYS * DAY) return "erase_due";
  return "notified";
}

/** The date text for the page and the email, in US Central time. */
export const dateText = (ms: number) =>
  new Date(ms).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "long", day: "numeric", year: "numeric" });

/** What an erase removes and what it keeps, in plain words (shown on the page and in the owners' email). */
export const ERASE_REMOVES = [
  "Every guest party: names, email addresses, phone numbers, mailing addresses, notes, passwords, replies and meal choices",
  "The message history (including the address or number each message went to) and QR check-in records",
  "Guest sign-in sessions and sign-in attempts, with their IP addresses",
  "Guest names and IP addresses recorded in the admin activity log up to that day",
  "The names, emails and notes on gifts and the names on shared photos",
];
export const ERASE_KEEPS = [
  "Photos and videos guests shared (the files stay until you delete them in Guest photos)",
  "Gift amounts and dates, for your records",
  "Your site settings and content, and your admin accounts",
];

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

/** The email to owners before an automatic erase. */
export function retentionNoticeEmail(dueMs: number, base: string, names: string) {
  const when = dateText(dueMs);
  const text = `Your guest data will be erased automatically on ${when}.

This is the retention rule you switched on in Admin > Data & privacy: guest personal data is erased after the wedding, so it is not kept longer than needed.

What will be erased:
${ERASE_REMOVES.map((l) => `- ${l}`).join("\n")}

What stays:
${ERASE_KEEPS.map((l) => `- ${l}`).join("\n")}

Before ${when}, download anything you want to keep (Admin > Data & privacy > Download all guest data). To stop the automatic erase or to choose another date, open the same page: ${base}/admin/privacy

${names}`;
  const html = `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;padding:24px;color:#2a2521">
<h1 style="font-weight:400;font-size:22px">Guest data will be erased on ${esc(when)}</h1>
<p>This is the retention rule you switched on in <b>Admin &gt; Data &amp; privacy</b>: guest personal data is erased after the wedding, so it is not kept longer than needed.</p>
<p><b>What will be erased</b></p><ul>${ERASE_REMOVES.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
<p><b>What stays</b></p><ul>${ERASE_KEEPS.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
<p>Before ${esc(when)}, download anything you want to keep. To stop the automatic erase or choose another date, <a href="${esc(base)}/admin/privacy">open Data &amp; privacy</a>.</p>
<p style="color:#6b6257;font-size:13px">${esc(names)}</p></div>`;
  return { subject: `Guest data will be erased on ${when}`, text, html };
}

