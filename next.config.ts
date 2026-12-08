import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Local demos run two copies at once, each building into its own folder (scripts/demo.mjs).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  partialPrefetching: true,
  // The embedded local-development database ships WebAssembly; load it from node_modules as-is.
  serverExternalPackages: ["@electric-sql/pglite"],
  // The invitation card is drawn on the server from these files, so ship them with that route.
  outputFileTracingIncludes: { "/admin/cards/file": ["./src/assets/fonts/*.woff", "./public/demo/**/card.jpg"], "/admin/guests/menu-pdf": ["./src/assets/fonts/*.woff"] },
  async headers() {
    const common = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ];
    return [
      { source: "/:path*", headers: common },
      {
        source: "/admin/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
