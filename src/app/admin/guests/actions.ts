"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { q, one } from "@/lib/db";
import { audit, currentAdmin } from "@/lib/auth";
import { newPartyPassword, revealPw } from "@/lib/guests";
import { ensureTitle } from "@/lib/titles-db";
import { addDays, fmtDue, remindersDueBy, todayCentral } from "@/lib/deadline";
import { cleanEmail, cleanTitle, normalisePhone, parseCsv, parseXlsx, partyLabel, rowsToParties } from "@/lib/guestcore";
import { demoBlocked } from "@/lib/demo";

export type GuestFormState = { ok?: boolean; error?: string; message?: string; password?: string } | undefined;

async function requireStaff() {
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  return me;
}

async function createParty(members: { first: string; last: string; title?: string }[], extra: { email?: string; phone?: string; address?: string; relationship?: string; admin_notes?: string; sms_ok?: boolean; smsOk?: boolean | null; ceremony?: boolean | null; card_wanted?: boolean | null }) {
  const { enc, lookup } = await newPartyPassword(members[0].first, members[0].last);
  const p = await one<{ id: string }>(
    `INSERT INTO parties (label, pw_enc, pw_lookup, email, phone, address, relationship, admin_notes, sms_ok, ceremony, card_wanted)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
    [partyLabel(members), enc, lookup, extra.email || null, extra.phone || null, extra.address || null,
      extra.relationship || null, extra.admin_notes || null, extra.sms_ok ?? extra.smsOk ?? false, extra.ceremony ?? false, extra.card_wanted ?? null],
  );
  for (const [i, m] of members.entries()) {
    await q("INSERT INTO party_members (party_id, position, first_name, last_name, title) VALUES ($1,$2,$3,$4,$5)", [p!.id, i, m.first, m.last, m.title ?? ""]);
  }
  return p!.id;
}

export async function importGuests(_: GuestFormState, fd: FormData): Promise<GuestFormState> {
  const me = await requireStaff();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Please choose a spreadsheet (.xlsx or .csv)." };
  if (file.size > 5_000_000) return { error: "That file is too large (5 MB limit)." };
  let rows;
  try {
    const buf = Buffer.from(await file.arrayBuffer());
    rows = /\.csv$/i.test(file.name) ? parseCsv(buf.toString("utf8")) : parseXlsx(buf);
  } catch (e) {
    return { error: `Could not read that file: ${(e as Error).message}` };
  }
  const { parties, skipped, children } = rowsToParties(rows);
  for (const t of new Set(parties.flatMap((p) => p.members.map((m) => m.title)).filter(Boolean))) await ensureTitle(t);
  if (!parties.length) return { error: "No guests found. The file needs First Name and Last Name columns." };

  const existing = new Set((await q<{ label: string }>("SELECT label FROM parties")).map((r) => r.label.toLowerCase()));
  let added = 0, dupes = 0, ceremonyUpdated = 0, titlesUpdated = 0;
  for (const p of parties) {
    const label = partyLabel(p.members);
    if (existing.has(label.toLowerCase())) {
      dupes++;
      // A "Ceremony" column also updates guests already on the list, so the sheet can be re-imported to set it.
      if (p.ceremony !== null) {
        const r = await q("UPDATE parties SET ceremony=$2 WHERE lower(label)=lower($1) AND ceremony<>$2 RETURNING id", [label, p.ceremony]);
        ceremonyUpdated += r.length;
      }
      // A Title column fills in titles for people already on the list (it never overwrites one set by hand).
      for (const [i, m] of p.members.entries()) {
        if (!m.title) continue;
        const r = await q("UPDATE party_members SET title=$3 WHERE party_id=(SELECT id FROM parties WHERE lower(label)=lower($1) LIMIT 1) AND position=$2 AND title='' RETURNING id", [label, i, m.title]);
        titlesUpdated += r.length;
      }
      continue;
    }
    await createParty(p.members, p);
    existing.add(label.toLowerCase()); added++;
  }
  await audit(me, "guests.imported", { file: file.name, added, dupes, skipped, ceremonyUpdated });
  revalidatePath("/admin/guests");
  return {
    ok: true,
    message: `Added ${added} part${added === 1 ? "y" : "ies"}.` +
      (dupes ? ` Skipped ${dupes} already on the list.` : "") + (skipped ? ` Skipped ${skipped} rows without a name.` : "") +
      (children ? ` Left out ${children} child${children === 1 ? "" : "ren"} listed in the sheet (children are not added as separate guests).` : "") +
      (ceremonyUpdated ? ` Updated the restricted-event invitation for ${ceremonyUpdated} existing part${ceremonyUpdated === 1 ? "y" : "ies"}.` : "") +
      (titlesUpdated ? ` Added titles for ${titlesUpdated} ${titlesUpdated === 1 ? "person" : "people"} already on the list.` : ""),
  };
}

function readMembers(fd: FormData) {
  const firsts = fd.getAll("first").map(String), lasts = fd.getAll("last").map(String), titles = fd.getAll("title").map(String);
  return firsts.map((f, i) => ({ title: cleanTitle(titles[i]), first: f.trim().slice(0, 60), last: (lasts[i] || "").trim().slice(0, 60) })).filter((m) => m.first);
}

export async function saveParty(_: GuestFormState, fd: FormData): Promise<GuestFormState> {
  const me = await requireStaff();
  const id = String(fd.get("id") || "");
  const members = readMembers(fd);
  if (!members.length) return { error: "Please enter at least one first name." };
  if (members.length > 6) return { error: "A party can have up to 6 people." };
  const rawEmail = String(fd.get("email") || ""), rawPhone = String(fd.get("phone") || "");
  const email = cleanEmail(rawEmail), phone = normalisePhone(rawPhone);
  if (rawEmail.trim() && !email) return { error: "That email address does not look right." };
  if (rawPhone.trim() && !phone) return { error: "That phone number does not look right. Use 10 digits, or + and the country code." };
  const extra = {
    email, phone, address: String(fd.get("address") || "").replace(/\r\n/g, "\n").trim().slice(0, 300),
    relationship: String(fd.get("relationship") || "").trim().slice(0, 80),
    admin_notes: String(fd.get("admin_notes") || "").trim().slice(0, 1000), sms_ok: fd.get("sms_ok") === "on",
    ceremony: fd.get("ceremony") === "on",
    card_wanted: fd.get("card_wanted") === "yes" ? true : fd.get("card_wanted") === "no" ? false : null,
  };

  if (!id) {
    const newId = await createParty(members, extra);
    for (const m of members) if (m.title) await ensureTitle(m.title);
    await audit(me, "guest.added", { party: partyLabel(members) });
    revalidatePath("/admin/guests");
    redirect(`/admin/guests/${newId}?created=1`);
  }

  const party = await one<{ id: string }>("SELECT id FROM parties WHERE id=$1", [id]);
  if (!party) return { error: "This party no longer exists." };
  await q(`UPDATE parties SET label=$2, email=$3, phone=$4, address=$5, relationship=$6, admin_notes=$7, sms_ok=$8, ceremony=$9, card_wanted=$10, updated_at=now() WHERE id=$1`,
    [id, partyLabel(members), extra.email || null, extra.phone || null, extra.address || null, extra.relationship || null, extra.admin_notes || null, extra.sms_ok, extra.ceremony, extra.card_wanted]);
  const current = await q<{ id: string; position: number }>("SELECT id, position FROM party_members WHERE party_id=$1 ORDER BY position", [id]);
  for (const [i, m] of members.entries()) {
    if (current[i]) await q("UPDATE party_members SET first_name=$2, last_name=$3, position=$4, title=$5 WHERE id=$1", [current[i].id, m.first, m.last, i, m.title]);
    else await q("INSERT INTO party_members (party_id, position, first_name, last_name, title) VALUES ($1,$2,$3,$4,$5)", [id, i, m.first, m.last, m.title]);
  }
  for (const extraRow of current.slice(members.length)) await q("DELETE FROM party_members WHERE id=$1", [extraRow.id]);
  for (const m of members) if (m.title) await ensureTitle(m.title);
  await audit(me, "guest.updated", { party: partyLabel(members) });
  revalidatePath(`/admin/guests/${id}`);
  revalidatePath("/admin/guests");
  return { ok: true, message: "Saved." };
}

export async function revealPassword(id: string): Promise<string> {
  const me = await requireStaff();
  const p = await one<{ pw_enc: string; label: string }>("SELECT pw_enc, label FROM parties WHERE id=$1", [id]);
  if (!p) return "";
  await audit(me, "guest.password_viewed", { party: p.label });
  return revealPw(p.pw_enc);
}

export async function regeneratePassword(_: GuestFormState, fd: FormData): Promise<GuestFormState> {
  if (demoBlocked()) return { error: demoBlocked()! };
  const me = await requireStaff();
  const id = String(fd.get("id"));
  const m = await one<{ first_name: string; last_name: string; label: string }>(
    "SELECT m.first_name, m.last_name, p.label FROM party_members m JOIN parties p ON p.id=m.party_id WHERE m.party_id=$1 ORDER BY m.position LIMIT 1", [id]);
  if (!m) return { error: "This party has no members." };
  const { pw, enc, lookup } = await newPartyPassword(m.first_name, m.last_name);
  await q("UPDATE parties SET pw_enc=$2, pw_lookup=$3, updated_at=now() WHERE id=$1", [id, enc, lookup]);
  await q("DELETE FROM guest_sessions WHERE party_id=$1", [id]);
  await audit(me, "guest.password_changed", { party: m.label });
  revalidatePath(`/admin/guests/${id}`);
  return { ok: true, password: pw, message: "New password created. The old one no longer works." };
}

export type DeadlineState = { error?: string; message?: string } | undefined;

/** Changes one guest's RSVP deadline. Moving it later re-opens their reply and lets the remaining reminders follow the new date. */
export async function setDeadline(_: DeadlineState, fd: FormData): Promise<DeadlineState> {
  const me = await requireStaff();
  const id = String(fd.get("id") || "");
  const due = String(fd.get("due") || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Guest not found." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return { error: "Please choose a date." };
  const today = todayCentral();
  if (due < today) return { error: "Please choose today or a later date." };
  if (due > addDays(today, 400)) return { error: "That date is too far away." };
  const p = await one<{ label: string; auto_reminders: number; rsvp_window: number }>("SELECT label, auto_reminders, rsvp_window FROM parties WHERE id=$1", [id]);
  if (!p) return { error: "Guest not found." };
  // Reminders already counted for the old date stay counted unless the new date puts them back in the future.
  const sent = Math.min(p.auto_reminders, remindersDueBy(due, today, p.rsvp_window));
  await q("UPDATE parties SET rsvp_due=$2, auto_reminders=$3, updated_at=now() WHERE id=$1", [id, due, sent]);
  await audit(me, "guest.deadline_changed", { party: p.label, due });
  revalidatePath(`/admin/guests/${id}`);
  return { message: `Reply-by date set to ${fmtDue(due)}.` };
}

export async function resetRsvp(fd: FormData) {
  const me = await requireStaff();
  const id = String(fd.get("id"));
  const p = await one<{ label: string }>("SELECT label FROM parties WHERE id=$1", [id]);
  if (!p) return;
  await q("UPDATE parties SET status='pending', rsvp_at=NULL, rsvp_by=NULL, guest_note=NULL, updated_at=now() WHERE id=$1", [id]);
  await q("UPDATE party_members SET menu=NULL WHERE party_id=$1", [id]);
  await q("DELETE FROM guest_sessions WHERE party_id=$1", [id]);
  await audit(me, "guest.rsvp_reset", { party: p.label });
  revalidatePath(`/admin/guests/${id}`);
  revalidatePath("/admin/guests");
}

export async function deleteParty(fd: FormData) {
  if (demoBlocked()) return;
  const me = await requireStaff();
  if (me.role === "planner") throw new Error("Planners cannot delete guests.");
  const id = String(fd.get("id"));
  const p = await one<{ label: string }>("DELETE FROM parties WHERE id=$1 RETURNING label", [id]);
  if (p) await audit(me, "guest.deleted", { party: p.label });
  revalidatePath("/admin/guests");
  redirect("/admin/guests");
}

/** Adds or removes the ticked parties on the restricted event list (Settings > restricted event). */
/** Sets one person's title straight from the guest list. */
export async function setMemberTitle(memberId: string, raw: string): Promise<{ ok: boolean }> {
  const me = await requireStaff();
  if (!/^[0-9a-f-]{36}$/i.test(memberId)) return { ok: false };
  const title = await ensureTitle(raw);
  const r = await one<{ label: string; party_id: string }>(
    "UPDATE party_members m SET title=$2 FROM parties p WHERE m.id=$1 AND p.id=m.party_id RETURNING p.label, p.id AS party_id", [memberId, title]);
  if (!r) return { ok: false };
  await audit(me, "guest.title_changed", { party: r.label });
  revalidatePath(`/admin/guests/${r.party_id}`);
  return { ok: true };
}

export type TitleState = { error?: string; message?: string } | undefined;

/** Adds a custom title (e.g. Chief, Nze, Lolo) to the dropdowns. */
export async function addTitle(_: TitleState, fd: FormData): Promise<TitleState> {
  const me = await requireStaff();
  const raw = String(fd.get("title") || "");
  if (!raw.trim()) return { error: "Type a title to add." };
  const exists = await one("SELECT 1 FROM name_titles WHERE lower(title)=lower($1)", [raw.replace(/\s+/g, " ").trim()]);
  if (exists) return { error: "That title is already on the list." };
  const t = await ensureTitle(raw);
  await audit(me, "titles.added", { party: t });
  revalidatePath("/admin/guests");
  return { message: `Added “${t}”.` };
}

/** Removes a title from the dropdowns. Guests who already have it keep it. */
export async function removeTitle(title: string) {
  const me = await requireStaff();
  await q("DELETE FROM name_titles WHERE title=$1", [title]);
  await audit(me, "titles.removed", { party: title });
  revalidatePath("/admin/guests");
}

export async function setCeremony(fd: FormData) {
  const me = await requireStaff();
  const ids = fd.getAll("ids").map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 1000);
  const value = fd.get("ceremony") === "1";
  if (!ids.length) return;
  for (const id of ids) await q("UPDATE parties SET ceremony=$2, updated_at=now() WHERE id=$1", [id, value]);
  await audit(me, value ? "guests.ceremony_added" : "guests.ceremony_removed", { count: ids.length });
  revalidatePath("/admin/guests");
}
