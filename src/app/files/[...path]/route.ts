import { currentAdmin } from "@/lib/auth";
import { currentParty } from "@/lib/guests";
import { readImage } from "@/lib/content";
import { getSettings } from "@/lib/settings";

// Uploaded photos (bridal party, QR codes, color boards) are only shown to signed-in guests and admins.
// The one exception is the theme's own images (password page, banners): the password page shows them
// before anyone signs in, so those exact files may be read by anyone.
export async function GET(_: Request, ctx: RouteContext<"/files/[...path]">) {
  const { path } = await ctx.params;
  const name = path.join("/");
  const themeImage = Object.values((await getSettings()).theme.images).includes(`/files/${name}`);
  const allowed = themeImage || (await currentParty()) || (await currentAdmin("full"));
  if (!allowed) return new Response("Not found", { status: 404 });
  const file = await readImage(name);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file.body as BodyInit, {
    headers: { "Content-Type": file.type, "Cache-Control": `${themeImage ? "public" : "private"}, max-age=3600`, "X-Content-Type-Options": "nosniff" },
  });
}
