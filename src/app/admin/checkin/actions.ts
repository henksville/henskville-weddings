"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { audit, currentAdmin } from "@/lib/auth";
import { requireFeature } from "@/lib/features";
import { EVENT_COOKIE, checkIn, eventsOfSite, partyOfCode, reissueCode, undoCheckin } from "@/lib/checkin-db";
import { one } from "@/lib/db";

// QR check-in (add-on). Any signed-in admin can check guests in, planners included: they run the door.

async function staff() {
  requireFeature("checkin");
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  return me;
}

/** The event this phone or tablet is checking guests in to. */
export async function chooseEvent(fd: FormData) {
  await staff();
  const id = String(fd.get("event") || "");
  if ((await eventsOfSite()).some((e) => e.id === id)) {
    (await cookies()).set(EVENT_COOKIE, id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  }
  const back = String(fd.get("back") || "");
  redirect(/^\/admin\/checkin(\/[A-Za-z0-9._-]{1,80})?$/.test(back) ? back : "/admin/checkin");
}

export async function checkInPeople(fd: FormData) {
  const me = await staff();
  const code = String(fd.get("code") || "");
  const eventId = String(fd.get("event") || "");
  const found = await partyOfCode(code);
  if (!found || !(await eventsOfSite()).some((e) => e.id === eventId)) redirect("/admin/checkin?bad=1");
  const people = fd.getAll("member").map(String);
  const n = await checkIn(found.partyId, people, eventId, me.name || me.email);
  const p = await one<{ label: string }>("SELECT label FROM parties WHERE id=$1", [found.partyId]);
  if (n) await audit(me, "checkin.in", { party: p?.label, event: eventId, people: n, oldCode: !found.current });
  revalidatePath("/admin/checkin");
  redirect(`/admin/checkin/${code}?done=${n}`);
}

export async function undoCheckIn(fd: FormData) {
  const me = await staff();
  const id = String(fd.get("id") || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/checkin");
  const r = await undoCheckin(id);
  if (r) {
    const p = await one<{ label: string }>("SELECT label FROM parties WHERE id=$1", [r.party_id]);
    await audit(me, "checkin.undo", { party: p?.label, event: r.event_id });
  }
  revalidatePath("/admin/checkin");
  redirect("/admin/checkin");
}

/** A new entry code for a party: the old QR shows "replaced" at the door. */
export async function reissueEntryCode(fd: FormData) {
  const me = await staff();
  const id = String(fd.get("id") || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const r = await reissueCode(id);
  const p = await one<{ label: string }>("SELECT label FROM parties WHERE id=$1", [id]);
  if (r) await audit(me, "checkin.reissued", { party: p?.label, version: r.entry_version });
  revalidatePath(`/admin/guests/${id}`);
}
