import "server-only";
import { PATH_RE, UPLOAD_TYPES } from "./upload-rules";
import { LOCAL_DATA_DIR } from "./local";

export const blobReady = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const devDir = `${LOCAL_DATA_DIR}/uploads`;

/** A short-lived signed link straight to the private file in storage (supports video seeking). */
export async function signedReadUrl(pathname: string): Promise<string> {
  const { issueSignedToken, presignUrl } = await import("@vercel/blob");
  const validUntil = Date.now() + 60 * 60 * 1000;
  const token = await issueSignedToken({ pathname, operations: ["get"], validUntil });
  return (await presignUrl(token, { operation: "get", pathname, access: "private", validUntil })).presignedUrl;
}

/** Confirms the file really arrived in storage and returns its size and type. */
export async function storedFile(pathname: string): Promise<{ size: number; contentType: string } | null> {
  if (!PATH_RE.test(pathname)) return null;
  if (blobReady()) {
    const { head } = await import("@vercel/blob");
    try { const h = await head(pathname); return { size: h.size, contentType: h.contentType }; } catch { return null; }
  }
  const { stat } = await import("node:fs/promises");
  try { const s = await stat(`${devDir}/${pathname}`); return { size: s.size, contentType: typeFor(pathname) }; } catch { return null; }
}

export const typeFor = (p: string) => Object.entries(UPLOAD_TYPES).find(([, v]) => p.endsWith(`.${v.ext}`))?.[0] ?? "application/octet-stream";

/** Local development only: keeps uploads on disk when there is no blob storage. */
export async function saveDevFile(pathname: string, buf: Buffer) {
  const { mkdir, writeFile } = await import("node:fs/promises");
  const dir = `${devDir}/${pathname.split("/").slice(0, -1).join("/")}`;
  await mkdir(dir, { recursive: true });
  await writeFile(`${devDir}/${pathname}`, buf);
}
export async function readDevFile(pathname: string) {
  const { readFile } = await import("node:fs/promises");
  try { return await readFile(`${devDir}/${pathname}`); } catch { return null; }
}

export async function deleteStored(pathname: string) {
  if (blobReady()) { const { del } = await import("@vercel/blob"); await del(pathname); return; }
  const { unlink } = await import("node:fs/promises");
  await unlink(`${devDir}/${pathname}`).catch(() => {});
}
