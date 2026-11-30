import { NextResponse } from "next/server";
import { one } from "@/lib/db";
import { audit, currentAdmin } from "@/lib/auth";
import { startPreview, type PreviewAs } from "@/lib/guests";
import { featureMissing } from "@/lib/features";

// Starts a read-only preview of the guest site as this party, then opens the right guest page.
export async function GET(req: Request, ctx: RouteContext<"/admin/guests/[id]/preview">) {
  const missing = featureMissing("viewAsGuest");
  if (missing) return missing;
  const me = await currentAdmin("full");
  if (!me) return NextResponse.redirect(new URL("/admin/login", req.url));
  const { id } = await ctx.params;
  const as = new URL(req.url).searchParams.get("as") as PreviewAs;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["pending", "attending", "declined"].includes(as)) return new Response("Not found", { status: 404 });
  const p = await one<{ label: string }>("SELECT label FROM parties WHERE id=$1", [id]);
  if (!p) return new Response("Not found", { status: 404 });
  const cookie = await startPreview(me.id, id, as);
  await audit(me, "guest.previewed", { party: p.label, as });
  const res = NextResponse.redirect(new URL(as === "pending" ? "/rsvp" : as === "attending" ? "/welcome" : "/with-love", req.url), 303);
  res.cookies.set(cookie.name, cookie.value, cookie.options);
  return res;
}
