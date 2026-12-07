// Runs one of the two sales demos locally, side by side with the other:
//   node scripts/demo.mjs essential    -> http://localhost:3001  (guest AMABELL-DEMO, admin demo@theodunzesdesigns.com / Essential-Demo-2027)
//   node scripts/demo.mjs signature    -> http://localhost:3002  (guest KWACART-DEMO, admin demo@theodunzesdesigns.com / Signature-Demo-2027)
// Each demo has its own embedded database (.data/demo-<plan>), build folder and cookies, and is filled
// with the made-up demo couple the first time it is opened. To start a demo fresh, stop it and delete .data/demo-<plan>.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

// Work from the repo folder, wherever this is started from.
process.chdir(fileURLToPath(new URL("..", import.meta.url)));

const plan = process.argv[2] === "signature" ? "signature" : process.argv[2] === "essential" ? "essential" : null;
if (!plan) { console.error("Usage: node scripts/demo.mjs essential|signature"); process.exit(1); }

const port = plan === "essential" ? 3001 : 3002;
const env = {
  ...process.env,
  HSK_PACKAGE: plan === "signature" ? "full" : "limited",
  // The Signature demo also shows guest photo and video sharing (a paid add-on on any package).
  HSK_ADDONS: plan === "signature" ? "uploads" : "",
  // Features switched off for this client, as the studio would set them (e.g. HSK_OFF=gifts,checkin).
  HSK_OFF: process.env.HSK_OFF || "",
  LOCAL_DATA_DIR: `./.data/demo-${plan}`,
  NEXT_DIST_DIR: `.next-demo-${plan}`,
  COOKIE_PREFIX: `demo${plan}`,
  DEMO_VARIANT: plan,
  // Prospects sign in to the demo admin with this shared email and password (shown in their account on the
  // business website). Demo mode also stops all sending and admin/settings changes.
  DEMO_MODE: "1",
  DEMO_ADMIN_EMAIL: "demo@theodunzesdesigns.com",
  DEMO_ADMIN_PASSWORD: plan === "signature" ? "Signature-Demo-2027" : "Essential-Demo-2027",
  // Both demo weddings are in Raleigh, North Carolina.
  NEXT_PUBLIC_SITE_TZ: "America/New_York",
  // Local only: the admin sign-in code is printed in this window instead of emailed.
  ADMIN_OWNER_EMAILS: process.env.ADMIN_OWNER_EMAILS || "owner@example.test",
  PLATFORM_ADMIN_EMAILS: process.env.PLATFORM_ADMIN_EMAILS || "support@example.test",
};

// The demo fills itself with the made-up couple the first time it is opened (src/lib/demo-fill.ts),
// the same way the live demos do.
console.log(`\n${plan} demo: http://localhost:${port}`);
const child = spawn("npx", ["next", "dev", "-p", String(port)], { env, stdio: "inherit", shell: process.platform === "win32" });
child.on("exit", (code) => process.exit(code ?? 0));
