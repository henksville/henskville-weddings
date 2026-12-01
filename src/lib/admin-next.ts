import "server-only";
import { cookies } from "next/headers";
import { COOKIE_PREFIX } from "./local";

// Where to go after the admin sign-in. Only the check-in pages may ask to come back (a staff member who scanned
// a guest's QR before signing in), so a link can never send someone elsewhere after they sign in.
export const NEXT_COOKIE = `${COOKIE_PREFIX}_admin_next`;
export const safeNext = (p: string | null | undefined) => (p && /^\/admin\/checkin(\/[A-Za-z0-9._-]{1,80})?$/.test(p) ? p : null);

export async function rememberNext(p: string) {
  const next = safeNext(p);
  if (next) (await cookies()).set(NEXT_COOKIE, next, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 900 });
}

/** The page to go to after signing in (used once), or the dashboard. */
export async function afterAdminSignIn(fallback = "/admin") {
  const jar = await cookies();
  const next = safeNext(jar.get(NEXT_COOKIE)?.value);
  jar.delete(NEXT_COOKIE);
  return next ?? fallback;
}
