import "server-only";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { currentParty } from "./guests";
import { getContent } from "./content";
import { getSettings } from "./settings";
import { chaptersFor, venuesFor } from "./content-defaults";

/** For the full-site pages: only guests who confirmed they are coming. Others are sent where they belong. */
export async function attendingGuest() {
  await connection();
  const party = await currentParty();
  if (!party) redirect("/");
  if (party.status === "pending") redirect("/rsvp");
  if (party.status === "declined") redirect("/with-love");
  const [content, settings] = await Promise.all([getContent(), getSettings()]);
  // Guests not on the restricted list never receive the restricted event's details.
  const onList = !settings.restricted.enabled || party.ceremony;
  return {
    party, settings,
    content: { ...content, venues: venuesFor(content.venues, onList) },
    chapters: chaptersFor(content, onList),
  };
}
