import "server-only";
import { q } from "./db";
import { storeImage } from "./content";
import { saveSettings } from "./settings";
import { saveContent } from "./content";
import { intakeToContent, intakeToSettings } from "./intake-map";
import { BLANK_INTAKE, type Intake } from "./intake-types";
import { importGuestRows, readGuestSheet } from "./guest-import";
import type { SiteContent } from "./content-defaults";
import type { Settings } from "./settings-core";

// The first fill of a newly built client site. The business site (theodunzesdesigns.com) set HANDOFF_URL and a
// one-time HANDOFF_TOKEN when it built this site. The first time the site is opened, it fetches the couple's
// wedding details, copies their photos into this site's own private storage, imports their guest list, and reports
// back. Runs once: a 'handoff_done' marker in site_content stops it running again (a failed run removes its marker).

type HandoffFile = { slot: string; name: string; size: number; url: string };
type Handoff = { pkg: "limited" | "full"; addons: string[]; ownerEmail: string; intake: Partial<Intake>; files: HandoffFile[] };

const MAX_PHOTO = 15 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
let settled = false; // this server instance already knows the fill is done (or not needed)

const enabled = () => !!process.env.HANDOFF_URL && !!process.env.HANDOFF_TOKEN && process.env.DEMO_MODE !== "1";

async function call(path: string, init?: RequestInit) {
  const base = process.env.HANDOFF_URL!.replace(/\/$/, "");
  return fetch(base + path, { ...init, headers: { ...init?.headers, Authorization: `Bearer ${process.env.HANDOFF_TOKEN}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(30_000) });
}

/** Only the business site's own file links (Vercel Blob or, locally, its handoff file route) are downloaded. */
function trustedUrl(u: string) {
  try {
    const url = new URL(u), base = new URL(process.env.HANDOFF_URL!);
    if (url.origin === base.origin) return true;
    return url.protocol === "https:" && /\.blob\.vercel-storage\.com$/.test(url.hostname);
  } catch { return false; }
}

async function download(f: HandoffFile, max: number): Promise<{ buf: Buffer; type: string } | null> {
  if (!trustedUrl(f.url)) return null;
  const sameOrigin = new URL(f.url).origin === new URL(process.env.HANDOFF_URL!).origin;
  const r = await fetch(f.url, { headers: sameOrigin ? { Authorization: `Bearer ${process.env.HANDOFF_TOKEN}` } : {}, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) return null;
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length || buf.length > max) return null;
  return { buf, type: (r.headers.get("content-type") || "").split(";")[0].trim() };
}

/** Image type from the file's first bytes, so a mislabelled file can't be stored as an image. */
function sniff(buf: Buffer): string | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

const words = (s: string) => s.toLowerCase().replace(/\.[a-z0-9]+$/, "").split(/[^a-z0-9]+/).filter((w) => w.length > 1);

/** Puts each copied photo where it belongs on the site. Returns notes for photos it couldn't place. */
export function placePhotos(settings: Settings, content: SiteContent, photos: { slot: string; name: string; path: string }[]): string[] {
  const notes: string[] = [];
  const img = settings.theme.images;
  for (const p of photos) {
    switch (p.slot) {
      case "home":
        if (!img.home) img.home = p.path;
        if (!img.gate) img.gate = p.path;
        else content.galleries.celebration.push(p.path);
        break;
      case "story": case "proposal":
        content.galleries.story.push(p.path);
        if (!img.storyPhoto) img.storyPhoto = p.path;
        break;
      case "gallery":
        content.galleries.celebration.push(p.path);
        break;
      case "card":
        if (!img.card) img.card = p.path; else notes.push(`Extra card photo not used: ${p.name}`);
        break;
      case "party": {
        const w = words(p.name);
        const people = [...content.party.bridesmaids, ...content.party.groomsmen];
        const match = people.find((m) => !m.photo && words(m.name).some((n) => w.includes(n)));
        if (match) match.photo = p.path; else notes.push(`Wedding party photo not matched to a name: ${p.name}`);
        break;
      }
      case "qr": {
        const n = p.name.toLowerCase();
        const key = n.includes("zelle") ? "zelle" : n.includes("venmo") ? "venmo" : n.includes("cash") ? "cashapp" : null;
        if (key && !content.gifts[key].qr) content.gifts[key].qr = p.path; else notes.push(`QR code not matched (name it zelle, venmo or cashapp): ${p.name}`);
        break;
      }
      default:
        notes.push(`Photo to place by hand (in Settings or Site content): ${p.name}`);
    }
  }
  return notes;
}

/** Does the first fill if this site has a handoff waiting. Safe to call on every request: cheap once done. */
export async function fillFromHandoffIfEmpty(): Promise<void> {
  if (settled || !enabled()) return;
  const won = await q("INSERT INTO site_content (key, data, updated_by) VALUES ('handoff_done', $1, 'handoff') ON CONFLICT (key) DO NOTHING RETURNING key",
    [JSON.stringify({ started: new Date().toISOString() })]);
  if (!won.length) { settled = true; return; }
  try {
    const res = await call("");
    if (res.status === 401) { console.log("Handoff token not accepted (already used or expired); skipping the first fill."); settled = true; return; }
    if (!res.ok) throw new Error(`Handoff fetch failed: HTTP ${res.status}`);
    const h = (await res.json()) as Handoff;
    const intake: Intake = { ...BLANK_INTAKE, ...h.intake };
    const settings = intakeToSettings(intake, h.pkg === "full" ? "full" : "limited", process.env.NEXT_PUBLIC_SITE_TZ || "America/New_York");
    if (settings.contactEmail === "hello@example.com" && h.ownerEmail) settings.contactEmail = h.ownerEmail;
    const content = intakeToContent(intake);
    content.galleries = { story: [], celebration: [] };
    const warnings: string[] = [];

    // Photos into this site's own private storage.
    const copied: { slot: string; name: string; path: string }[] = [];
    for (const f of h.files.filter((x) => x.slot !== "guests")) {
      try {
        const got = await download(f, MAX_PHOTO);
        const type = got ? sniff(got.buf) : null;
        if (!got || !type || !IMAGE_TYPES.includes(type)) { warnings.push(`Photo not copied: ${f.name}`); continue; }
        copied.push({ slot: f.slot, name: f.name, path: await storeImage(got.buf, type) });
      } catch { warnings.push(`Photo not copied: ${f.name}`); }
    }
    warnings.push(...placePhotos(settings, content, copied));
    await saveSettings(settings, "handoff");
    await saveContent(content, "handoff");

    // Guest list.
    let guests = 0, skipped = 0;
    const list = h.files.find((x) => x.slot === "guests");
    if (list) {
      try {
        const got = await download(list, 5 * 1024 * 1024);
        if (!got) throw new Error("download failed");
        const r = await importGuestRows(readGuestSheet(list.name, got.buf));
        guests = r.added; skipped = r.skipped + r.dupes;
        if (r.children) warnings.push(`${r.children} children in the guest list were left out (children aren't separate guests).`);
      } catch (e) { warnings.push(`Guest list not imported (${(e as Error).message}). Import it from Guests in the admin.`); }
    }

    await q("UPDATE site_content SET data=$1, updated_at=now() WHERE key='handoff_done'",
      [JSON.stringify({ done: new Date().toISOString(), photos: copied.length, guests, skipped, warnings })]);
    await q("INSERT INTO audit_log (admin_email, action, detail) VALUES ('handoff', 'site.filled_from_details', $1)",
      [JSON.stringify({ photos: copied.length, guests, skipped, warnings: warnings.length })]);
    await call("/done", { method: "POST", body: JSON.stringify({ photos: copied.length, guests, skipped, warnings }) }).catch(() => {});
    settled = true;
    console.log(`Filled from the couple's details: ${copied.length} photos, ${guests} guest parties.`);
  } catch (e) {
    await q("DELETE FROM site_content WHERE key='handoff_done'"); // try again on a later request
    console.error("First fill failed; will retry:", (e as Error).message);
  }
}
