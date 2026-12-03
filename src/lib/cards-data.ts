import "server-only";
import { q } from "./db";
import { getContent } from "./content";
import { getSettings } from "./settings";
import { venuesFor } from "./content-defaults";
import { partyLabel } from "./guestcore";
import { revealPw } from "./guests";
import type { CardGuest } from "./card";

export type CardRow = {
  id: string; label: string; status: string; ceremony: boolean; address: string | null; card_wanted: boolean | null; card_general: boolean;
  card_mailed_at: string | null; pw_enc: string; people: { title?: string; first: string; last: string }[] | null;
};

const SELECT = `SELECT p.id, p.label, p.status, p.ceremony, p.address, p.card_wanted, p.card_general, p.card_mailed_at, p.pw_enc,
  (SELECT json_agg(json_build_object('title', title, 'first', first_name, 'last', last_name) ORDER BY position) FROM party_members WHERE party_id=p.id) AS people
  FROM parties p`;
const ORDER = ` ORDER BY lower((SELECT last_name FROM party_members WHERE party_id=p.id ORDER BY position LIMIT 1)), lower(p.label)`;

/** Parties who asked for a printed card (and are coming). */
export const cardRequests = () => q<CardRow>(`${SELECT} WHERE p.card_wanted AND p.status <> 'declined'${ORDER}`);
export const cardRows = (ids: string[]) => q<CardRow>(`${SELECT} WHERE p.id = ANY($1::uuid[])${ORDER}`, [ids]);

export const envelopeName = (r: CardRow) => (r.people?.length ? partyLabel(r.people, true) : r.label);

/** What goes on each card, plus the events that guest is invited to (guests on the restricted list see every event). */
export async function cardInputs(rows: CardRow[], withPassword: boolean) {
  const [{ venues }, settings] = await Promise.all([getContent(), getSettings()]);
  const all = !settings.restricted.enabled;
  const guests: CardGuest[] = rows.map((r) => ({ names: envelopeName(r), ceremony: r.ceremony, password: withPassword ? revealPw(r.pw_enc) : undefined }));
  return { guests, venuesOf: (g: CardGuest) => venuesFor(venues, all || g.ceremony) };
}
