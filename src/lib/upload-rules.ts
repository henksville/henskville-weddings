// Rules for guest photo and video uploads, shared by the browser and the server.
export const UPLOAD_TYPES: Record<string, { ext: string; video: boolean }> = {
  "image/jpeg": { ext: "jpg", video: false }, "image/png": { ext: "png", video: false }, "image/webp": { ext: "webp", video: false },
  "image/heic": { ext: "heic", video: false }, "image/heif": { ext: "heif", video: false },
  "video/mp4": { ext: "mp4", video: true }, "video/quicktime": { ext: "mov", video: true }, "video/webm": { ext: "webm", video: true },
};
export const MAX_PHOTO = 30 * 1024 * 1024;   // 30 MB
export const MAX_VIDEO = 500 * 1024 * 1024;  // 500 MB
export const MAX_PER_PARTY = 60;

/** Error message for a file a guest picked, or null if it is fine. */
export function uploadError(type: string, size: number): string | null {
  const t = UPLOAD_TYPES[type];
  if (!t) return "Please choose a photo (JPEG, PNG, HEIC) or a video (MP4, MOV).";
  if (size <= 0) return "That file is empty.";
  if (size > (t.video ? MAX_VIDEO : MAX_PHOTO)) return t.video ? "Videos can be up to 500 MB." : "Photos can be up to 30 MB.";
  return null;
}

/** Every upload lives under its guest party's own folder, so a guest can only ever write there. */
export const uploadPath = (partyId: string, id: string, type: string) => `guests/${partyId}/${id}.${UPLOAD_TYPES[type]?.ext ?? "bin"}`;
export const PATH_RE = /^guests\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.(jpg|png|webp|heic|heif|mp4|mov|webm)$/;
export const isVideoPath = (p: string) => /\.(mp4|mov|webm)$/.test(p);
