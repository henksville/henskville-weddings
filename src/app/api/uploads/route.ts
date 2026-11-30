import { handleUploadPresigned, type HandleUploadPresignedBody } from "@vercel/blob/client";
import { issueSignedToken } from "@vercel/blob";
import { one } from "@/lib/db";
import { currentParty } from "@/lib/guests";
import { MAX_PER_PARTY, MAX_PHOTO, MAX_VIDEO, PATH_RE, UPLOAD_TYPES } from "@/lib/upload-rules";
import { featureMissing } from "@/lib/features";

// Hands a confirmed guest a one-hour, single-file upload link into their own folder.
export async function POST(req: Request) {
  const missing = featureMissing("uploads");
  if (missing) return missing;
  const body = (await req.json()) as HandleUploadPresignedBody;
  try {
    const result = await handleUploadPresigned({
      body, request: req,
      getSignedToken: async (pathname) => {
        const party = await currentParty();
        if (!party || party.status !== "attending" || party.preview) throw new Error("Only confirmed guests can share photos.");
        const m = PATH_RE.exec(pathname);
        if (!m || m[1] !== party.id) throw new Error("Invalid file name.");
        const n = await one<{ n: number }>("SELECT count(*)::int AS n FROM guest_uploads WHERE party_id=$1", [party.id]);
        if ((n?.n ?? 0) >= MAX_PER_PARTY) throw new Error(`You can share up to ${MAX_PER_PARTY} files. Thank you!`);
        const video = /\.(mp4|mov|webm)$/.test(pathname);
        const types = Object.entries(UPLOAD_TYPES).filter(([, v]) => v.video === video).map(([t]) => t);
        const max = video ? MAX_VIDEO : MAX_PHOTO, validUntil = Date.now() + 60 * 60 * 1000;
        const token = await issueSignedToken({ pathname, operations: ["put"], validUntil, allowedContentTypes: types, maximumSizeInBytes: max });
        return { token, urlOptions: { allowedContentTypes: types, maximumSizeInBytes: max, addRandomSuffix: false, validUntil } };
      },
    });
    return Response.json(result);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
