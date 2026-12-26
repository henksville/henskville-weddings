"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { fmtDue, pastDue } from "@/lib/deadline";
import { q, one } from "@/lib/db";
import { audit, clientInfo } from "@/lib/auth";
import { mealWindow } from "@/lib/meal-change";
import { choiceLines } from "@/lib/menu";
import { accessEnded, currentParty, endGuestSession, endPreview, pwLookup, startGuestSession } from "@/lib/guests";
import { getSettings, siteUrl } from "@/lib/settings";
import { smsConsentText } from "@/lib/sms-consent";
import { hasFeature } from "@/lib/plans";
import { requireFeature } from "@/lib/features";
import { sendPassAfterRsvp } from "@/lib/passes";
import { notifyAdmins } from "@/lib/notify";
import { addressError, cleanAddress, cleanEmail, formatAddress, menuError, normaliseGuestPassword, normalisePhone, type MailAddress, type MenuChoice } from "@/lib/guestcore";

const personName = (m: { first_name: string; last_name: string }) => `${m.first_name} ${m.last_name}`.trim();

export type GateState = { error?: string } | undefined;

const home = (status: string) => (status === "pending" ? "/rsvp" : status === "attending" ? "/welcome" : "/with-love");

export async function guestSignIn(_: GateState, fd: FormData): Promise<GateState> {
  const raw = String(fd.get("password") || "");
  const { ip } = await clientInfo();
  const who = (await getSettings()).couple.contact;
  const fails = await one<{ n: number }>("SELECT count(*)::int AS n FROM guest_attempts WHERE ip=$1 AND NOT ok AND created_at > now() - interval '15 minutes'", [ip]);
  if ((fails?.n ?? 0) >= 10) return { error: `Too many tries. Please wait 15 minutes, or contact ${who}.` };
  if (await accessEnded()) return { error: "Guest access has now closed. Thank you for celebrating with us." };

  const party = normaliseGuestPassword(raw).length >= 6
    ? await one<{ id: string; status: string }>("SELECT id, status FROM parties WHERE pw_lookup=$1", [pwLookup(raw)])
    : null;
  await q("INSERT INTO guest_attempts (ip, ok) VALUES ($1,$2)", [ip, !!party]);
  if (!party) return { error: `That password was not recognised. Please check your invitation, or contact ${who}.` };
  await startGuestSession(party.id);
  // The menu lives in the shared layout, which Next.js keeps between pages; redraw it.
  revalidatePath("/", "layout");
  redirect(home(party.status));
}

export type RsvpPayload = {
  attending: boolean; by: string; menus: MenuChoice[]; phone: string; email: string; note: string; smsOk: boolean;
  card?: boolean | null; mail?: Partial<MailAddress> | null;
};
export type RsvpState = { error?: string } | undefined;

export async function submitRsvp(_: RsvpState, fd: FormData): Promise<RsvpState> {
  const party = await currentParty();
  if (!party) redirect("/");
  if (party.preview) return { error: "This is an admin preview, so the reply was not saved." };
  if (party.status !== "pending") redirect(home(party.status));
  if (pastDue(party.rsvp_due)) return { error: `Our reply date (${fmtDue(party.rsvp_due)}) has passed. Please contact ${(await getSettings()).couple.contact} directly.` };

  let p: RsvpPayload;
  try { p = JSON.parse(String(fd.get("payload") || "")); } catch { return { error: "Something went wrong. Please try again." }; }
  const note = String(p.note || "").trim().slice(0, 1000);
  const by = party.members.find((m) => `${m.first_name} ${m.last_name}`.trim() === p.by) ? p.by : `${party.members[0].first_name} ${party.members[0].last_name}`.trim();

  if (!p.attending) {
    const declined = await one("UPDATE parties SET status='declined', guest_note=$2, rsvp_at=now(), rsvp_by=$3, updated_at=now() WHERE id=$1 AND status='pending' RETURNING id", [party.id, note || null, by]);
    if (declined) notifyAdmins("no", { party: party.label, people: party.members.map(personName), note: note || null }, `/admin/guests/${party.id}`);
    // The menu lives in the shared layout, which Next.js keeps between pages; redraw it.
    revalidatePath("/", "layout");
    redirect("/with-love?thanks=1");
  }

  const { menu, couple } = await getSettings();
  if (menu.enabled) {
    if (!Array.isArray(p.menus) || p.menus.length !== party.members.length) return { error: "Please choose a menu for everyone in your party." };
    for (const [i, m] of p.menus.entries()) {
      const err = menuError(menu, m);
      if (err) return { error: `${party.members[i].first_name}: ${err}` };
    }
  }
  const email = cleanEmail(p.email), phone = normalisePhone(p.phone);
  if (!email && !phone) return { error: "Please give a mobile number or an email so we can send you updates." };
  const cards = hasFeature("cards");
  if (cards && typeof p.card !== "boolean") return { error: "Please tell us whether you would like a printed invitation." };
  const card = cards ? p.card : null;
  let address: string | null = null;
  if (card) {
    const a = cleanAddress(p.mail);
    const aerr = addressError(a);
    if (aerr) return { error: `Printed invitation: ${aerr}` };
    address = formatAddress(a);
  }

  const texts = hasFeature("sms") && !!phone && p.smsOk === true;
  const done = await one("UPDATE parties SET status='attending', guest_note=$2, rsvp_at=now(), rsvp_by=$3, email=coalesce($4, email), phone=coalesce($5, phone), sms_ok=$6, sms_agreed_at=CASE WHEN $6 THEN now() END, sms_wording=$9, card_wanted=$7, address=coalesce($8, address), updated_at=now() WHERE id=$1 AND status='pending' RETURNING id",
    [party.id, note || null, by, email || null, phone || null, texts, card, address, texts ? smsConsentText(couple.names) : null]);
  if (!done) redirect("/");
  if (menu.enabled) {
    for (const [i, m] of party.members.entries()) {
      const c = p.menus[i];
      const clean = Object.fromEntries(menu.courses.map((k) => [k.key, c[k.key] ?? []]));
      await q("UPDATE party_members SET menu=$2 WHERE id=$1", [m.id, JSON.stringify(clean)]);
    }
  }
  // QR check-in add-on: their entry pass by email and text (never blocks the reply).
  await sendPassAfterRsvp(party.id);
  notifyAdmins("yes", {
    party: party.label, people: party.members.map(personName), note: note || null,
    meals: menu.enabled ? party.members.map((m, i) => ({ name: personName(m), lines: choiceLines(menu, Object.fromEntries(menu.courses.map((k) => [k.key, p.menus[i]?.[k.key] ?? []]))) })) : [],
  }, `/admin/guests/${party.id}`);
  // The menu lives in the shared layout, which Next.js keeps between pages; redraw it.
  revalidatePath("/", "layout");
  redirect("/welcome");
}

export async function guestSignOut() {
  const party = await currentParty();
  if (party?.preview) {
    await endPreview();
    // The menu lives in the shared layout, which Next.js keeps between pages; redraw it.
    revalidatePath("/", "layout");
    redirect(`/admin/guests/${party.id}`);
  }
  await endGuestSession();
  // The menu lives in the shared layout, which Next.js keeps between pages; redraw it.
  revalidatePath("/", "layout");
  redirect("/");
}

// ---------- Card gifts through Stripe Checkout ----------
export type GiftState = { error?: string } | undefined;

export async function startGift(_: GiftState, fd: FormData): Promise<GiftState> {
  requireFeature("gifts");
  const { giftCents } = await import("@/lib/stripe-core");
  const { stripe, stripeReady, stripeTestMode } = await import("@/lib/stripe");
  const party = await currentParty();
  if (!party || party.status === "pending") redirect("/");
  if (party.preview) return { error: "This is an admin preview, so no payment was started." };
  if (!stripeReady()) return { error: "Card gifts are not switched on yet. Please try again soon." };
  const amount = giftCents(String(fd.get("amount") || ""));
  if ("error" in amount) return { error: amount.error };
  const note = String(fd.get("note") || "").trim().slice(0, 300);
  const { headers } = await import("next/headers");
  const base = process.env.NODE_ENV === "production" ? await siteUrl() : `http://${(await headers()).get("host")}`;
  const couple = (await getSettings()).couple.names;
  let session: { id: string; url: string };
  try {
    session = await stripe<{ id: string; url: string }>("POST", "checkout/sessions", {
      mode: "payment",
      submit_type: "pay",
      client_reference_id: party.id,
      customer_email: party.email || undefined,
      success_url: `${base}/with-love?gift=thanks&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/with-love?gift=cancelled`,
      line_items: { 0: { quantity: 1, price_data: { currency: "usd", unit_amount: amount.cents, product_data: { name: `Wedding gift for ${couple}` } } } },
      payment_intent_data: { description: `Wedding gift from ${party.label}` },
      metadata: { party_id: party.id, from: party.label, note: note.slice(0, 450) },
    });
  } catch {
    return { error: "We could not open the secure payment page just now. Please try again in a moment." };
  }
  await q("INSERT INTO gifts (party_id, from_label, session_id, amount_cents, note, test_mode) VALUES ($1,$2,$3,$4,$5,$6)",
    [party.id, party.label, session.id, amount.cents, note || null, stripeTestMode()]);
  redirect(session.url);
}

export type MealState = { error?: string } | undefined;

/**
 * An attending party's one meal change (Signature, while the couple allows it and before the cut-off).
 * Only the meals change; the reply, names and contact details stay as they were.
 */
export async function changeMeals(_: MealState, fd: FormData): Promise<MealState> {
  const party = await currentParty();
  if (!party) redirect("/");
  if (party.preview) return { error: "This is an admin preview, so the change was not saved." };
  if (party.status !== "attending") redirect(home(party.status));
  const s = await getSettings();
  const w = mealWindow(s);
  if (!hasFeature("menu") || !s.menu.enabled) redirect("/reservation");
  if (party.meal_changed_at) return { error: "You have already used your one meal change. Please contact " + s.couple.contact + " if something else changes." };
  if (!w.open) return { error: `Meal choices closed on ${w.untilText}. Please contact ${s.couple.contact} directly.` };
  let menus: MenuChoice[];
  try { menus = JSON.parse(String(fd.get("menus") || "")); } catch { return { error: "Something went wrong. Please try again." }; }
  if (!Array.isArray(menus) || menus.length !== party.members.length) return { error: "Please choose a menu for everyone in your party." };
  for (const [i, m] of menus.entries()) {
    const err = menuError(s.menu, m);
    if (err) return { error: `${party.members[i].first_name}: ${err}` };
  }
  // One change only: the first request to claim it wins, so a double click or a second tab can't change twice.
  const claimed = await one("UPDATE parties SET meal_changed_at=now(), updated_at=now() WHERE id=$1 AND status='attending' AND meal_changed_at IS NULL RETURNING id", [party.id]);
  if (!claimed) return { error: "You have already used your one meal change." };
  const before: Record<string, string> = {}, after: Record<string, string> = {};
  for (const [i, m] of party.members.entries()) {
    const clean = Object.fromEntries(s.menu.courses.map((k) => [k.key, menus[i][k.key] ?? []]));
    const name = `${m.first_name} ${m.last_name}`.trim();
    before[name] = m.menu ? choiceLines(s.menu, m.menu).map(([l, v]) => `${l}: ${v}`).join("; ") : "none";
    after[name] = choiceLines(s.menu, clean).map(([l, v]) => `${l}: ${v}`).join("; ");
    await q("UPDATE party_members SET menu=$2 WHERE id=$1", [m.id, JSON.stringify(clean)]);
  }
  await audit(null, "guest.meal_changed", { party: party.label, before, after }, party.email ?? undefined);
  notifyAdmins("changed", {
    party: party.label, people: party.members.map(personName),
    mealChanges: party.members.map((m, i) => ({ name: personName(m), before: m.menu ? choiceLines(s.menu, m.menu) : [], after: choiceLines(s.menu, Object.fromEntries(s.menu.courses.map((k) => [k.key, menus[i][k.key] ?? []]))) })),
  }, `/admin/guests/${party.id}`);
  revalidatePath("/", "layout");
  redirect("/reservation?changed=1");
}
