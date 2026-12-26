"use client";
import { titleOptions } from "@/lib/titles";
import Link from "next/link";
import { useActionState, useState } from "react";
import { importGuests, saveParty, revealPassword, regeneratePassword, resetRsvp, deleteParty, type GuestFormState } from "./actions";

const Msg = ({ s }: { s: GuestFormState }) => (
  <>
    {s?.error && <p className="a-err" role="alert">{s.error}</p>}
    {s?.message && <p className="a-ok">{s.message}</p>}
    {s?.resend && <p><Link href="/admin/invites">Go to Invitations to send it again</Link></p>}
  </>
);

export type GuestOpts = { listName: string | null; sms: boolean; cards: boolean };

export function ImportForm({ opts }: { opts: GuestOpts }) {
  const [s, act, pending] = useActionState(importGuests, undefined);
  return (
    <form action={act} className="a-form">
      <label htmlFor="file">Guest spreadsheet (.xlsx or .csv)</label>
      <input id="file" name="file" type="file" accept=".xlsx,.csv" required />
      <p className="a-note">Uses the columns Title, First Name, Last Name, Partner Title, Partner First/Last Name, Child names, Email Address, Phone Number and address.
        {opts.listName && <> An optional <b>Ceremony</b> column (Yes or blank) marks who is invited to the {opts.listName.toLowerCase()}.</>}
        {opts.sms && <> Guests agree to texts themselves when they reply, so a <b>Text OK</b> column is ignored.</>}
        {" "}People already on the list are skipped, so it is safe to import again{opts.listName ? "; a Ceremony column also updates them" : ""}.</p>
      <button className="a-btn" disabled={pending}>{pending ? "Importing…" : "Import guests"}</button>
      <Msg s={s} />
    </form>
  );
}

type M = { title: string; first: string; last: string };
type P = { id?: string; members: M[]; email?: string | null; phone?: string | null; address?: string | null; relationship?: string | null; admin_notes?: string | null; sms_ok?: boolean; sms_agreed?: string; ceremony?: boolean; card_wanted?: boolean | null };

export function PartyForm({ party, titles, opts }: { party: P; titles: string[]; opts: GuestOpts }) {
  const [s, act, pending] = useActionState(saveParty, undefined);
  const [members, setMembers] = useState<M[]>(party.members.length ? party.members : [{ title: "", first: "", last: "" }]);
  const set = (i: number, k: keyof M, v: string) => setMembers(members.map((m, j) => (j === i ? { ...m, [k]: v } : m)));
  return (
    <form action={act} className="a-form">
      {party.id && <input type="hidden" name="id" value={party.id} />}
      <h3>People in this party</h3>
      <p className="a-note">Everyone here shares one password and one reply. The first person is the main contact. A title (for example Mr., Mrs. or Dr.) is optional; it appears before the first name in greetings, emails, texts and the printed card. Add your own titles, such as Chief or Rev., on the Guests &amp; RSVPs page.</p>
      {members.map((m, i) => (
        <div className="a-inline" key={i}>
          <div className="a-title"><label>Title</label><select name="title" value={m.title} onChange={(e) => set(i, "title", e.target.value)}>
            <option value="">No title</option>
            {titleOptions(titles, m.title).map((t) => <option key={t} value={t}>{t}</option>)}
          </select></div>
          <div><label>First name</label><input name="first" value={m.first} onChange={(e) => set(i, "first", e.target.value)} required={i === 0} /></div>
          <div><label>Last name</label><input name="last" value={m.last} onChange={(e) => set(i, "last", e.target.value)} /></div>
          {members.length > 1 && <button type="button" className="a-link danger" onClick={() => setMembers(members.filter((_, j) => j !== i))}>Remove</button>}
        </div>
      ))}
      {members.length < 6 && <button type="button" className="a-link" onClick={() => setMembers([...members, { title: "", first: "", last: members[0]?.last || "" }])}>+ Add a person</button>}

      {opts.listName && <>
        <h3>Invited to</h3>
        <p className="a-note">Everyone is invited to every event except the {opts.listName.toLowerCase()}, which only guests ticked here see.</p>
        <label className="a-check"><input type="checkbox" name="ceremony" defaultChecked={party.ceremony ?? false} /> Also invited to the {opts.listName.toLowerCase()}</label>
      </>}

      <h3>Contact</h3>
      <div className="a-inline">
        <div><label htmlFor="email">Email</label><input id="email" name="email" type="email" defaultValue={party.email || ""} /></div>
        <div><label htmlFor="phone">Mobile phone</label><input id="phone" name="phone" type="tel" defaultValue={party.phone || ""} placeholder="816 555 0100" /></div>
      </div>
      {opts.sms && (party.sms_ok
        ? <label className="a-check"><input type="checkbox" name="sms_ok" defaultChecked /> Send texts to this guest (they agreed{party.sms_agreed && ` on ${party.sms_agreed}`}). Changing their number turns texts off.</label>
        : <p className="a-note">Texts are off for this guest. Only the guest can turn them on, by ticking the box when they reply.</p>)}
      <label htmlFor="address">Mailing address</label>
      <textarea id="address" name="address" rows={3} defaultValue={party.address || ""} placeholder={"123 Main St\nApt 4\nCity, ST 12345"} />
      {opts.cards && <>
        <label htmlFor="card_wanted">Printed invitation card</label>
        <select id="card_wanted" name="card_wanted" defaultValue={party.card_wanted === true ? "yes" : party.card_wanted === false ? "no" : ""}>
          <option value="">Not asked yet (they choose when they reply)</option>
          <option value="yes">Yes, mail them a printed card</option>
          <option value="no">No, digital only</option>
        </select>
      </>}
      <label htmlFor="relationship">Relationship to the couple</label>
      <input id="relationship" name="relationship" defaultValue={party.relationship || ""} placeholder="e.g. Bride's family, Groom's friend" />
      <label htmlFor="admin_notes">Private notes (only admins see these)</label>
      <textarea id="admin_notes" name="admin_notes" rows={3} defaultValue={party.admin_notes || ""} />
      <button className="a-btn" disabled={pending}>{pending ? "Saving…" : party.id ? "Save changes" : "Add party and create password"}</button>
      <Msg s={s} />
    </form>
  );
}

export function PasswordBox({ id }: { id: string }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [s, act, pending] = useActionState(regeneratePassword, undefined);
  const shown = s?.password || pw;
  return (
    <div className="a-form">
      <div className="a-pw">{shown ? <code>{shown}</code> : <span className="a-note">Hidden</span>}
        {!shown && <button type="button" className="a-link" disabled={busy} onClick={async () => { setBusy(true); setPw(await revealPassword(id)); setBusy(false); }}>{busy ? "…" : "Show password"}</button>}
        {shown && <button type="button" className="a-link" onClick={() => navigator.clipboard?.writeText(shown)}>Copy</button>}
      </div>
      <form action={act} onSubmit={(e) => { if (!confirm("Create a new password? The old one will stop working, including on printed cards.")) e.preventDefault(); }}>
        <input type="hidden" name="id" value={id} />
        <button className="a-link" disabled={pending}>{pending ? "Creating…" : "Create a new password"}</button>
      </form>
      <Msg s={s} />
    </div>
  );
}

export function DangerButtons({ id, status, canDelete }: { id: string; status: string; canDelete: boolean }) {
  return (
    <div className="a-row-actions">
      {status !== "pending" && (
        <form action={resetRsvp} onSubmit={(e) => { if (!confirm("Reopen this reply? Their answer and menu choices will be cleared and they can reply again.")) e.preventDefault(); }}>
          <input type="hidden" name="id" value={id} /><button className="a-btn ghost">Reopen their RSVP</button>
        </form>
      )}
      {canDelete && (
        <form action={deleteParty} onSubmit={(e) => { if (!confirm("Delete this party from the guest list? This cannot be undone.")) e.preventDefault(); }}>
          <input type="hidden" name="id" value={id} /><button className="a-link danger">Delete party</button>
        </form>
      )}
    </div>
  );
}

/** Ticks or unticks every guest checkbox in the given form. */
export function SelectAll({ form }: { form: string }) {
  return (
    <label className="a-check">
      <input type="checkbox" onChange={(e) => {
        document.querySelectorAll<HTMLInputElement>(`#${form} input[name="ids"]`).forEach((c) => { c.checked = e.target.checked; });
      }} /> Select all shown
    </label>
  );
}
