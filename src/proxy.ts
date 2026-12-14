import { NextRequest, NextResponse } from "next/server";

// Enforced in production only: dev mode needs eval() for React's Fast Refresh, which a strict
// script-src would block (React itself never uses eval() once built for production).
// A per-request CSP nonce locks script-src to only the scripts Next.js itself renders (Next
// auto-applies this nonce to its own inline/hydration scripts), blocking any injected <script>
// from running even if an XSS bug ever let one through. Images and inline styles stay permissive:
// this app uses plain <img> for client-uploaded Vercel Blob photos and inline style props
// throughout, so locking those down would need a much larger refactor.
const prod = process.env.NODE_ENV === "production";

export function proxy(req: NextRequest) {
  if (!prod) return NextResponse.next();

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.vercel-storage.com",
    "font-src 'self'",
    "connect-src 'self' https://*.vercel-storage.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");

  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);

  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
