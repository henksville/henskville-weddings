import { rememberNext } from "@/lib/admin-next";

// "Staff sign in" from a check-in page: remember the page, then go to the admin sign-in.
export async function GET(req: Request) {
  await rememberNext(new URL(req.url).searchParams.get("next") ?? "");
  return Response.redirect(new URL("/admin/login", req.url), 303);
}
