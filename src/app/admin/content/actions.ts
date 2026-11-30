"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { audit, can, currentAdmin } from "@/lib/auth";
import { getContent, saveContent, storeImage } from "@/lib/content";
import { DEFAULT_CONTENT, type SiteContent } from "@/lib/content-defaults";
import { demoBlocked } from "@/lib/demo";

async function staff() {
  const me = await currentAdmin("full");
  if (!me) redirect("/admin/login");
  return me;
}

const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.slice(0, max) : "");
const arr = <T,>(v: unknown, f: (x: Record<string, unknown>) => T, max = 60): T[] =>
  Array.isArray(v) ? v.slice(0, max).map((x) => f((x ?? {}) as Record<string, unknown>)) : [];
const texts = (v: unknown) => (Array.isArray(v) ? v.slice(0, 40).map((x) => str(x, 5000)).filter((x) => x.trim()) : []);
const url = (v: unknown) => { const s = str(v, 500).trim(); return !s || /^https:\/\//.test(s) ? s : ""; };
const img = (v: unknown) => { const s = str(v, 300); return /^\/(files\/content|demo)\/[\w./-]+$/.test(s) && !s.includes("..") ? s : ""; };
const hex = (v: unknown) => { const s = str(v, 9); return /^#[0-9a-f]{6}$/i.test(s) ? s : "#888888"; };
const sid = (v: unknown) => str(v, 40) || Math.random().toString(36).slice(2, 10);

/** Rebuilds the content from what the browser sent, keeping only known fields of the right shape. */
function clean(c: Record<string, unknown>): SiteContent {
  const o = (v: unknown) => (v ?? {}) as Record<string, unknown>;
  const story = o(c.story), party = o(c.party), travel = o(c.travel), gifts = o(c.gifts), home = o(c.home), trad = o(c.traditions), gal = o(c.galleries);
  const member = (m: Record<string, unknown>) => ({ id: sid(m.id), name: str(m.name, 80), role: str(m.role, 80), photo: img(m.photo) });
  const palette = (p: Record<string, unknown>) => ({ title: str(p.title, 60), colors: arr(p.colors, (x) => [str((x as unknown as unknown[])[0], 40), hex((x as unknown as unknown[])[1])] as [string, string], 12) });
  const chapter = (a: Record<string, unknown>) => ({ n: Math.max(1, Math.min(9, Math.floor(Number(a.n) || 1))), dress: str(a.dress, 1000), groups: arr(a.groups, palette, 8), board: img(a.board), image: img(a.image) });
  const heads = Array.isArray(party.headings) ? party.headings : [];
  const pics = (v: unknown) => (Array.isArray(v) ? v.slice(0, 80).map(img).filter(Boolean) : []);
  const pay = (p: Record<string, unknown>) => ({ handle: str(p.handle, 80), qr: img(p.qr) });
  return {
    home: { tagline: str(home.tagline, 300) || DEFAULT_CONTENT.home.tagline },
    story: { title: str(story.title, 120), intro: texts(story.intro), proposalTitle: str(story.proposalTitle, 120), proposal: texts(story.proposal), closing: texts(story.closing) },
    party: { bridesmaids: arr(party.bridesmaids, member, 30), groomsmen: arr(party.groomsmen, member, 30), headings: [str(heads[0], 60), str(heads[1], 60)] },
    venues: arr(c.venues, (v) => ({ id: sid(v.id), chapter: Math.max(1, Math.min(9, Math.floor(Number(v.chapter) || 1))), title: str(v.title, 80), date: str(v.date, 60), time: str(v.time, 40), name: str(v.name, 120), address: str(v.address, 200), restricted: v.restricted === true }), 12),
    chapters: arr(c.chapters, chapter, 9),
    traditions: { title: str(trad.title, 120), text: texts(trad.text) },
    galleries: { story: pics(gal.story), celebration: pics(gal.celebration) },
    travel: { airport: str(travel.airport, 120), airportAddress: str(travel.airportAddress, 200), notes: str(travel.notes, 2000) },
    hotels: arr(c.hotels, (h) => ({ id: sid(h.id), name: str(h.name, 120), address: str(h.address, 200), link: url(h.link), note: str(h.note, 300) }), 20),
    todo: arr(c.todo, (t) => ({ id: sid(t.id), title: str(t.title, 120), when: str(t.when, 80), address: str(t.address, 200), link: url(t.link), note: str(t.note, 600) }), 30),
    gifts: { amazon: url(gifts.amazon), message: str(gifts.message, 600), zelle: pay(o(gifts.zelle)), venmo: pay(o(gifts.venmo)), cashapp: pay(o(gifts.cashapp)) },
  };
}

export async function saveSiteContent(json: string): Promise<{ ok?: boolean; error?: string }> {
  const me = await staff();
  if (demoBlocked()) return { error: demoBlocked()! };
  let next: SiteContent;
  try { next = clean(JSON.parse(json)); } catch { return { error: "Could not read the changes. Please reload and try again." }; }
  const prev = await getContent();
  // Payment details decide where money goes, so only Owners may change them.
  if (!can.managePayments(me.role) && JSON.stringify({ ...prev.gifts, message: "" }) !== JSON.stringify({ ...next.gifts, message: "" })) {
    return { error: "Only Owners can change payment handles, QR codes or the registry link." };
  }
  await saveContent(next, me.email);
  const changed = (Object.keys(next) as (keyof SiteContent)[]).filter((k) => JSON.stringify(prev[k]) !== JSON.stringify(next[k]));
  await audit(me, "content.saved", { sections: changed.join(", ") || "none" });
  for (const p of ["/home", "/our-story", "/celebration", "/inner-circle", "/attire", "/your-stay", "/with-love"]) revalidatePath(p);
  return { ok: true };
}

export async function uploadContentImage(fd: FormData): Promise<{ url?: string; error?: string }> {
  await staff();
  const f = fd.get("file");
  if (!(f instanceof File) || !f.size) return { error: "No file received." };
  if (f.size > 3_000_000) return { error: "That image is too large after resizing (3 MB limit)." };
  if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return { error: "Please upload a JPEG, PNG or WebP image." };
  try {
    return { url: await storeImage(Buffer.from(await f.arrayBuffer()), f.type) };
  } catch (e) {
    console.error("[upload]", (e as Error).message);
    return { error: "The image could not be saved. Please try again." };
  }
}
