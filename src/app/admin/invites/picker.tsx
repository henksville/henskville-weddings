"use client";
import { useActionState, useMemo, useState } from "react";
import { emailContent, MAX_REMINDERS, reminderSms, smsSegments, updateEmail, updateSmsText, UPDATE_SMS_MAX, type Brand, type Kind } from "@/lib/templates";
import { cancelQueued, queueMessages, sendNow } from "./actions";
import { addDays, fmtDue, pastDue, scheduleFor, todayCentral, type RsvpWindow } from "@/lib/deadline";
import { pageItems } from "../pager-utils";

export type Row = {
  id: string; label: string; name: string; last_name: string; first_name: string; status: string; ceremony: boolean; has_email: boolean; has_phone: boolean; sms_ok: boolean;
  invites: number; reminders: number; waiting: number; last_sent: string | null; rsvp_due: string | null;
};

const FILTERS = {
  new: ["Not invited yet", (r: Row) => r.invites === 0 && r.status === "pending"],
  pending: ["Awaiting reply", (r: Row) => r.status === "pending"],
  missed: ["Missed their reply-by date", (r: Row) => r.status === "pending" && pastDue(r.rsvp_due)],
  coming: ["Coming", (r: Row) => r.status === "attending"],
  ceremony: ["Guests on the restricted event list (not declined)", (r: Row) => r.ceremony && r.status !== "declined"],
  active: ["Everyone except not coming", (r: Row) => r.status !== "declined"],
  all: ["Everyone", () => true],
} as const;
type F = keyof typeof FILTERS;

const CONTACT_FILTERS = {
  "": ["Any contact info", () => true],
  "has-email": ["Has email", (r: Row) => r.has_email],
  "no-email": ["Missing email", (r: Row) => !r.has_email],
  "has-phone": ["Has phone", (r: Row) => r.has_phone],
  "no-phone": ["Missing phone", (r: Row) => !r.has_phone],
} as const;
type C = keyof typeof CONTACT_FILTERS;
const PER_PAGE_OPTIONS = [25, 50, 100] as const;

/** smsFeature: texts are part of this client's package. smsOn: the text service is connected. */
export function InvitePicker({ rows, smsOn, smsFeature, brand, listName, autoReminders, sampleEvents, menu, checkin = false, emailAtCap = false }: {
  rows: Row[]; smsOn: boolean; smsFeature: boolean; brand: Brand; listName: string | null; autoReminders: boolean;
  sampleEvents: { title: string; date: string }[]; menu: boolean; checkin?: boolean; emailAtCap?: boolean;
}) {
  const [filter, setFilter] = useState<F>("new");
  const [contact, setContact] = useState<C>("");
  const [kind, setKind] = useState<Kind | "update">("invite");
  const [upd, setUpd] = useState({ subject: "", body: "", sms: "", includePassword: false, includePass: false });
  const [term, setTerm] = useState("");
  const [sort, setSort] = useState<"last" | "first">("last");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [email, setEmail] = useState(true);
  const [smsPick, setSms] = useState(false);
  const sms = smsPick && kind !== "invite"; // guests agree to texts when they reply, so an invitation is always an email
  const [win, setWin] = useState<RsvpWindow>(60);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<(typeof PER_PAGE_OPTIONS)[number]>(25);
  const [s, act, pending] = useActionState(queueMessages, undefined);

  const shown = useMemo(() => {
    const t = term.toLowerCase();
    const list = rows.filter((r) => FILTERS[filter][1](r) && CONTACT_FILTERS[contact][1](r) && `${r.label} ${r.name}`.toLowerCase().includes(t));
    const key = (r: Row) => (sort === "last" ? `${r.last_name}\u0000${r.first_name}` : `${r.first_name}\u0000${r.last_name}`).toLowerCase();
    return [...list].sort((a, b) => key(a).localeCompare(key(b)));
  }, [rows, filter, contact, term, sort]);
  // Reset to page 1 whenever the filter changes (React's render-time state-reset pattern, not an effect).
  const filterKey = `${filter}|${contact}|${term}|${sort}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) { setPrevFilterKey(filterKey); setPage(1); }
  const pages = Math.max(1, Math.ceil(shown.length / perPage));
  const curPage = Math.min(page, pages);
  const pageRows = shown.slice((curPage - 1) * perPage, curPage * perPage);
  // Families: parties whose main guest shares a last name, shown together with one tick box for all of them.
  const families = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const r of shown) { const k = (r.last_name || "").toLowerCase(); m.set(k, [...(m.get(k) ?? []), r.id]); }
    return m;
  }, [shown]);
  const setMany = (ids: string[], on: boolean) => { const n = new Set(picked); for (const id of ids) { if (on) n.add(id); else n.delete(id); } setPicked(n); };
  const toggle = (id: string) => { const n = new Set(picked); if (n.has(id)) n.delete(id); else n.add(id); setPicked(n); };
  const allOn = shown.length > 0 && shown.every((r) => picked.has(r.id));
  const chosen = rows.filter((r) => picked.has(r.id));
  const reach = { email: chosen.filter((r) => r.has_email).length, sms: chosen.filter((r) => r.has_phone && r.sms_ok).length };
  const sample = { firstNames: chosen[0]?.first_name || "Adaeze", password: "ABCDEFG-XXXX", events: sampleEvents, menu, passUrl: `https://${brand.domain}/pass/example`, due: kind === "invite" ? (chosen[0]?.rsvp_due ?? addDays(todayCentral(), win)) : (chosen[0]?.rsvp_due ?? null) };
  const mail = kind === "update" ? updateEmail(brand, upd, sample) : emailContent(brand, kind, sample);
  const text = kind === "update" ? updateSmsText(brand, upd, sample) : kind === "reminder" ? reminderSms(brand, sample) : "";
  const emailOn = email && !emailAtCap;
  const total = (emailOn ? reach.email : 0) + (sms ? reach.sms : 0);

  return (
    <form action={act} className="a-form" onSubmit={(e) => { if (!confirm(`Send ${total} message${total === 1 ? "" : "s"} now? This cannot be undone once they go out.`)) e.preventDefault(); }}>
      <div className="a-pager">
        <span className="a-note">{shown.length} matching</span>
        <div className="a-pager-controls">
          <select aria-label="Guests per page" value={perPage} onChange={(e) => setPerPage(Number(e.target.value) as (typeof PER_PAGE_OPTIONS)[number])}>
            {PER_PAGE_OPTIONS.map((n) => <option key={n} value={n}>{n} per page</option>)}
          </select>
          {pages > 1 && (
            <span className="a-tabs">
              <button type="button" aria-label="First page" className="a-pager-arrow" disabled={curPage <= 1} onClick={() => setPage(1)}>&laquo;</button>
              <button type="button" aria-label="Previous page" className="a-pager-arrow" disabled={curPage <= 1} onClick={() => setPage(curPage - 1)}>&lsaquo;</button>
              {pageItems(curPage, pages).map((it, i) => it === "…"
                ? <span key={`e${i}`} className="a-pager-ellipsis">&hellip;</span>
                : <button key={it} type="button" className={it === curPage ? "on" : ""} onClick={() => setPage(it)}>{it}</button>)}
              <button type="button" aria-label="Next page" className="a-pager-arrow" disabled={curPage >= pages} onClick={() => setPage(curPage + 1)}>&rsaquo;</button>
              <button type="button" aria-label="Last page" className="a-pager-arrow" disabled={curPage >= pages} onClick={() => setPage(pages)}>&raquo;</button>
            </span>
          )}
        </div>
      </div>
      <div className="a-inline">
        <div><label htmlFor="flt">Show</label>
          <select id="flt" value={filter} onChange={(e) => setFilter(e.target.value as F)}>
            {Object.entries(FILTERS).map(([k, [l]]) => <option key={k} value={k}>{k === "ceremony" && listName ? `Invited to the ${listName.toLowerCase()} (not declined)` : l}</option>)}
          </select></div>
        <div><label htmlFor="srch">Search</label><input id="srch" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="First or last name" /></div>
        <div><label htmlFor="srt">Sort by</label>
          <select id="srt" value={sort} onChange={(e) => setSort(e.target.value as "last" | "first")}>
            <option value="last">Last name (families together)</option><option value="first">First name</option>
          </select></div>
        <div><label htmlFor="ctc">Contact</label>
          <select id="ctc" value={contact} onChange={(e) => setContact(e.target.value as C)}>
            {Object.entries(CONTACT_FILTERS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
          </select></div>
      </div>
      <div className="a-table-wrap i-list">
        <table className="a-table">
          <thead><tr>
            <th><input type="checkbox" aria-label="Select all matching this filter" checked={allOn} onChange={() => {
              const n = new Set(picked); for (const r of shown) { if (allOn) n.delete(r.id); else n.add(r.id); } setPicked(n);
            }} /></th>
            <th>Guest</th><th>Email</th>{smsFeature && <th>Text</th>}<th>Sent so far</th>
          </tr></thead>
          <tbody>
            {pageRows.map((r, i) => {
              const fam = families.get((r.last_name || "").toLowerCase()) ?? [];
              const startsFamily = sort === "last" && fam.length > 1 && (i === 0 || (pageRows[i - 1].last_name || "").toLowerCase() !== (r.last_name || "").toLowerCase());
              const famOn = fam.every((id) => picked.has(id));
              return [
              startsFamily && (
                <tr key={`fam-${r.id}`} className="i-family">
                  <td><input type="checkbox" checked={famOn} onChange={() => setMany(fam, !famOn)} aria-label={`Select the ${r.last_name} family`} /></td>
                  <td colSpan={smsFeature ? 4 : 3}><b>{r.last_name} family</b> <span className="a-note">· {fam.length} invitations · tick to select them all</span></td>
                </tr>
              ),
              <tr key={r.id} className={`${picked.has(r.id) ? "i-on" : ""}${sort === "last" && fam.length > 1 ? " i-in-family" : ""}`} onClick={(e) => { if ((e.target as HTMLElement).tagName !== "INPUT") toggle(r.id); }}>
                <td><input type="checkbox" checked={picked.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Select ${r.label}`} /></td>
                <td data-label="Guest"><b>{r.name}</b>{r.status !== "pending" && <small className="a-note"> · {r.status === "attending" ? "coming" : "not coming"}</small>}</td>
                <td data-label="Email">{r.has_email ? "✓" : <span className="a-note">none</span>}</td>
                {smsFeature && <td data-label="Text">{r.has_phone ? (r.sms_ok ? "✓" : <span className="a-note">not agreed</span>) : <span className="a-note">none</span>}</td>}
                <td data-label="Sent so far" className="a-note">
                  {r.invites ? `Invited${r.invites > 1 ? ` ×${r.invites}` : ""}` : "Not invited"}{r.reminders ? ` · ${r.reminders}/${MAX_REMINDERS} reminders` : ""}{r.waiting ? ` · ${r.waiting} waiting` : ""}{r.status === "pending" && r.rsvp_due ? (pastDue(r.rsvp_due) ? ` · missed ${fmtDue(r.rsvp_due, "short")}` : ` · reply by ${fmtDue(r.rsvp_due, "short")}`) : ""}
                </td>
              </tr>,
              ];
            })}
            {!shown.length && <tr><td colSpan={5} className="a-note">No guests in this view.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="a-note">{picked.size} selected · {reach.email} have email{smsFeature && <> · {reach.sms} can get texts</>}</p>

      <div className="i-options">
        <fieldset><legend>Send</legend>
          <label className="a-check"><input type="radio" name="kind" value="invite" checked={kind === "invite"} onChange={() => setKind("invite")} /> Invitation</label>
          <label className="a-check"><input type="radio" name="kind" value="reminder" checked={kind === "reminder"} onChange={() => setKind("reminder")} /> Reminder (only to guests who have not replied, up to {MAX_REMINDERS} each{autoReminders ? " on top of the automatic ones" : ""})</label>
          <label className="a-check"><input type="radio" name="kind" value="update" checked={kind === "update"} onChange={() => { setKind("update"); if (filter === "new") setFilter("coming"); }} /> Update (your own message, for example a change of time or venue)</label>
          {kind === "invite" && <label className="a-check"><input type="checkbox" name="resend" /> Send again to guests already invited</label>}
        </fieldset>
        {kind === "invite" && (
          <fieldset><legend>Time to reply</legend>
            {([60, 30] as const).map((w) => (
              <label key={w} className="a-check"><input type="radio" name="window" value={w} checked={win === w} onChange={() => setWin(w)} /> {w} days, reply by {fmtDue(addDays(todayCentral(), w), "short")}{autoReminders ? ` (${scheduleFor(w).length} automatic reminders)` : ""}</label>
            ))}
            <p className="a-note">Counts from the day the invitation goes out. Guests who were already invited keep their date; change it on their guest page.</p>
          </fieldset>
        )}
        <fieldset><legend>By</legend>
          <label className="a-check"><input type="checkbox" name="email" checked={emailOn} disabled={emailAtCap} onChange={(e) => setEmail(e.target.checked)} /> Email{emailAtCap && <span className="a-note"> (today&rsquo;s cap is reached — resumes after midnight)</span>}</label>
          {smsFeature && <label className="a-check"><input type="checkbox" name="sms" checked={sms} disabled={!smsOn || kind === "invite"} onChange={(e) => setSms(e.target.checked)} /> Text message{!smsOn ? " (not connected yet)" : kind === "invite" && " (not for invitations: guests agree to texts when they reply)"}</label>}
        </fieldset>
      </div>

      {kind === "update" && (
        <fieldset className="i-update">
          <legend>Your update</legend>
          <p className="a-note">Guests who said they are not coming are never sent updates. Type <b>{"{names}"}</b> to insert each guest&rsquo;s first names. The email starts with &ldquo;Dear &hellip;&rdquo; and ends &ldquo;With love, {brand.names}&rdquo; automatically.</p>
          {email && <>
            <label htmlFor="usub">Email subject</label>
            <input id="usub" name="subject" maxLength={150} value={upd.subject} onChange={(e) => setUpd({ ...upd, subject: e.target.value })} placeholder="e.g. A change to the reception time" />
            <label htmlFor="ubody">Email message (leave a blank line between paragraphs)</label>
            <textarea id="ubody" name="body" rows={7} maxLength={5000} value={upd.body} onChange={(e) => setUpd({ ...upd, body: e.target.value })} />
          </>}
          {sms && <>
            <label htmlFor="usms">Text message</label>
            <textarea id="usms" name="smsBody" rows={3} value={upd.sms} onChange={(e) => setUpd({ ...upd, sms: e.target.value })} placeholder={`e.g. The reception now starts at 7 PM. Details at ${brand.domain}`} />
            <p className={text.length > UPDATE_SMS_MAX ? "a-err" : "a-note"}>{text.length} of {UPDATE_SMS_MAX} characters, including &ldquo;{brand.names}:&rdquo; and the opt-out note</p>
          </>}
          <label className="a-check"><input type="checkbox" name="includePassword" checked={upd.includePassword} onChange={(e) => setUpd({ ...upd, includePassword: e.target.checked })} /> Include each guest&rsquo;s password and the website link</label>
          {checkin && <label className="a-check"><input type="checkbox" name="includePass" checked={upd.includePass} onChange={(e) => setUpd({ ...upd, includePass: e.target.checked })} /> Include each guest&rsquo;s wedding-day entry pass (QR code link). Only guests who said yes get one.</label>}
        </fieldset>
      )}

      <details className="i-preview" open={kind === "update" || undefined}>
        <summary>Preview the {kind === "invite" ? "invitation" : kind === "reminder" ? "reminder" : "update"}</summary>
        <div className="i-prev-grid">
          <div><h3>Email</h3><p className="a-note">Subject: {mail.subject}</p>
            <iframe title="Email preview" srcDoc={mail.html} sandbox="" /></div>
          {text && smsFeature && <div><h3>Text message</h3><div className="i-sms">{text}</div>
            <p className="a-note">{text.length} characters · {smsSegments(text)} text segment(s) per guest</p></div>}
        </div>
        <p className="a-note">Each guest gets their own names and password. The preview uses a sample.</p>
      </details>

      <input type="hidden" name="ids" value={JSON.stringify([...picked])} />
      <button className="a-btn" disabled={pending || !total}>{pending ? "Sending…" : `Queue ${total} message${total === 1 ? "" : "s"}`}</button>
      {s?.error && <p className="a-err" role="alert">{s.error}</p>}
      {s?.message && <p className="a-ok">{s.message}</p>}
    </form>
  );
}

export function QueueButtons({ hasWaiting }: { hasWaiting: boolean }) {
  const [s1, now, p1] = useActionState(sendNow, undefined);
  const [s2, cancel, p2] = useActionState(cancelQueued, undefined);
  if (!hasWaiting && !s1 && !s2) return <p className="a-note">Nothing is waiting. Waiting messages also send on their own every 5 minutes.</p>;
  return (
    <div className="a-row-actions">
      <form action={now}><button className="a-btn ghost" disabled={p1}>{p1 ? "Sending…" : "Send the next batch now"}</button></form>
      <form action={cancel} onSubmit={(e) => { if (!confirm("Cancel every message that is still waiting? Messages already sent are not affected.")) e.preventDefault(); }}>
        <button className="a-link danger" disabled={p2}>Cancel all waiting messages</button>
      </form>
      {(s1?.message || s2?.message) && <span className="a-ok">{s1?.message ?? s2?.message}</span>}
    </div>
  );
}
