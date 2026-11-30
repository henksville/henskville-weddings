import { one } from "@/lib/db";
import { currentAdmin } from "@/lib/auth";
import { currentParty } from "@/lib/guests";
import { blobReady, readDevFile, signedReadUrl, typeFor } from "@/lib/uploads";
import { PATH_RE } from "@/lib/upload-rules";

// Guest photos and videos. Admins see everything; confirmed guests see approved files and their own.
export async function GET(_: Request, ctx: RouteContext<"/files/guests/[party]/[file]">) {
  const { party, file } = await ctx.params;
  const pathname = `guests/${party}/${file}`;
  const notFound = new Response("Not found", { status: 404 });
  if (!PATH_RE.test(pathname)) return notFound;
  const u = await one<{ status: string; party_id: string | null }>("SELECT status, party_id FROM guest_uploads WHERE pathname=$1", [pathname]);
  if (!u) return notFound;

  let allowed = !!(await currentAdmin("full"));
  if (!allowed) {
    const p = await currentParty();
    allowed = !!p && p.status === "attending" && (u.status === "approved" || u.party_id === p.id);
  }
  if (!allowed) return notFound;

  if (blobReady()) {
    // Send the browser straight to storage with a one-hour signed link; this also lets videos seek.
    return new Response(null, { status: 302, headers: { Location: await signedReadUrl(pathname), "Cache-Control": "private, no-store" } });
  }
  const buf = await readDevFile(pathname);
  if (!buf) return notFound;
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": typeFor(pathname), "Cache-Control": "private, no-store" } });
}
