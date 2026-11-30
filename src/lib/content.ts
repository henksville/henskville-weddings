import "server-only";
import { randomUUID } from "node:crypto";
import { q, one } from "./db";
import { DEFAULT_CONTENT, type SiteContent } from "./content-defaults";
import { LOCAL_DATA_DIR } from "./local";

/** Saved content, with any section the database does not have yet filled from the defaults. */
export async function getContent(): Promise<SiteContent> {
  const row = await one<{ data: Partial<SiteContent> }>("SELECT data FROM site_content WHERE key='main'");
  const d = row?.data ?? {};
  return {
    ...DEFAULT_CONTENT, ...d,
    party: { ...DEFAULT_CONTENT.party, ...d.party },
    traditions: { ...DEFAULT_CONTENT.traditions, ...d.traditions },
    galleries: { ...DEFAULT_CONTENT.galleries, ...d.galleries },
  } as SiteContent;
}

export async function saveContent(data: SiteContent, by: string) {
  await q(
    `INSERT INTO site_content (key, data, updated_by, updated_at) VALUES ('main', $1, $2, now())
     ON CONFLICT (key) DO UPDATE SET data=EXCLUDED.data, updated_by=EXCLUDED.updated_by, updated_at=now()`,
    [JSON.stringify(data), by],
  );
}

/**
 * Stores an uploaded image. Files are private: guests and admins see them through /files/...,
 * which checks they are signed in. Without blob credentials (local development) files go to .data/uploads.
 */
export async function storeImage(buf: Buffer, contentType: string): Promise<string> {
  const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
  const name = `content/${randomUUID()}.${ext}`;
  if (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID) {
    const { put } = await import("@vercel/blob");
    await put(name, buf, { access: "private", contentType, addRandomSuffix: false });
  } else {
    if (process.env.NODE_ENV === "production") throw new Error("File storage is not connected.");
    const { mkdir, writeFile } = await import("node:fs/promises");
    await mkdir(`${LOCAL_DATA_DIR}/uploads/content`, { recursive: true });
    await writeFile(`${LOCAL_DATA_DIR}/uploads/${name}`, buf);
  }
  return `/files/${name}`;
}

export async function readImage(name: string): Promise<{ body: ReadableStream | Buffer; type: string } | null> {
  if (!/^content\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name)) return null;
  const type = name.endsWith(".png") ? "image/png" : name.endsWith(".webp") ? "image/webp" : "image/jpeg";
  if (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID) {
    const { get } = await import("@vercel/blob");
    const r = await get(name, { access: "private" });
    return r?.stream ? { body: r.stream, type } : null;
  }
  const { readFile } = await import("node:fs/promises");
  try { return { body: await readFile(`${LOCAL_DATA_DIR}/uploads/${name}`), type }; } catch { return null; }
}
