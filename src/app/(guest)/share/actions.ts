"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { q, one } from "@/lib/db";
import { currentParty } from "@/lib/guests";
import { blobReady, deleteStored, saveDevFile, storedFile } from "@/lib/uploads";
import { MAX_PER_PARTY, PATH_RE, UPLOAD_TYPES, uploadError, uploadPath } from "@/lib/upload-rules";
import { requireFeature } from "@/lib/features";

async function guest() {
  const p = await currentParty();
  if (!p || p.status !== "attending") throw new Error("Only confirmed guests can share photos.");
  if (p.preview) throw new Error("This is an admin preview, so uploads are turned off.");
  return p;
}

/** The storage path the browser should upload this file to (in the guest's own folder). */
export async function newUploadPath(type: string, size: number): Promise<{ path?: string; direct?: boolean; error?: string }> {
  requireFeature("uploads");
  let p;
  try { p = await guest(); } catch (e) { return { error: (e as Error).message }; }
  const err = uploadError(type, size);
  if (err) return { error: err };
  const n = await one<{ n: number }>("SELECT count(*)::int AS n FROM guest_uploads WHERE party_id=$1", [p.id]);
  if ((n?.n ?? 0) >= MAX_PER_PARTY) return { error: `You can share up to ${MAX_PER_PARTY} files. Thank you!` };
  return { path: uploadPath(p.id, randomUUID(), type), direct: blobReady() };
}

/** Called after the file has reached storage: checks it is really there and records it for review. */
export async function recordUpload(pathname: string, caption: string): Promise<{ ok?: boolean; error?: string }> {
  requireFeature("uploads");
  let p;
  try { p = await guest(); } catch (e) { return { error: (e as Error).message }; }
  const m = PATH_RE.exec(pathname);
  if (!m || m[1] !== p.id) return { error: "That upload could not be matched to you." };
  const f = await storedFile(pathname);
  if (!f) return { error: "The file did not finish uploading. Please try again." };
  const type = UPLOAD_TYPES[f.contentType] ? f.contentType : Object.keys(UPLOAD_TYPES).find((t) => pathname.endsWith(`.${UPLOAD_TYPES[t].ext}`))!;
  await q(`INSERT INTO guest_uploads (party_id, from_label, pathname, content_type, size, caption) VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (pathname) DO NOTHING`, [p.id, p.label, pathname, type, f.size, caption.trim().slice(0, 200) || null]);
  revalidatePath("/share");
  return { ok: true };
}

/** Local development only (no blob storage): the file is sent through the server instead. */
export async function devUpload(fd: FormData): Promise<{ ok?: boolean; error?: string }> {
  requireFeature("uploads");
  if (process.env.NODE_ENV === "production" || blobReady()) return { error: "Not available." };
  const path = String(fd.get("path") || ""), file = fd.get("file");
  if (!(file instanceof File)) return { error: "No file received." };
  const p = await guest();
  if (PATH_RE.exec(path)?.[1] !== p.id) return { error: "Invalid file name." };
  await saveDevFile(path, Buffer.from(await file.arrayBuffer()));
  return { ok: true };
}

export async function removeMyUpload(id: string): Promise<void> {
  requireFeature("uploads");
  const p = await guest();
  const u = await one<{ pathname: string }>("DELETE FROM guest_uploads WHERE id=$1 AND party_id=$2 RETURNING pathname", [id, p.id]);
  if (u) await deleteStored(u.pathname).catch(() => {});
  revalidatePath("/share");
}
