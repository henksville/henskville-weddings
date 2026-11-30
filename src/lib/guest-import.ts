import "server-only";
import { q, one } from "./db";
import { newPartyPassword } from "./guests";
import { ensureTitle } from "./titles-db";
import { parseCsv, parseXlsx, partyLabel, rowsToParties } from "./guestcore";

// Adding guests from a spreadsheet: used by the admin's Import button and by the first fill of a new site (handoff).

export type PartyExtra = { email?: string; phone?: string; address?: string; relationship?: string; admin_notes?: string; sms_ok?: boolean; smsOk?: boolean | null; ceremony?: boolean | null; card_wanted?: boolean | null };

export async function createParty(members: { first: string; last: string; title?: string }[], extra: PartyExtra) {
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

/** Reads a .csv or .xlsx guest list. Throws with a readable message if the file can't be read. */
export function readGuestSheet(name: string, buf: Buffer) {
  return /\.csv$/i.test(name) ? parseCsv(buf.toString("utf8")) : parseXlsx(buf);
}

export type ImportResult = { added: number; dupes: number; skipped: number; children: number; ceremonyUpdated: number; titlesUpdated: number };

/** Adds every new party from the sheet's rows. Parties already on the list are skipped (their Ceremony and titles are filled in). */
export async function importGuestRows(rows: ReturnType<typeof parseCsv>): Promise<ImportResult> {
  const { parties, skipped, children } = rowsToParties(rows);
  for (const t of new Set(parties.flatMap((p) => p.members.map((m) => m.title)).filter(Boolean))) await ensureTitle(t);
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
  return { added, dupes, skipped, children, ceremonyUpdated, titlesUpdated };
}
