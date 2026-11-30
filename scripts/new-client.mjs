// Sets up a new client: their own Neon database, Vercel project (this repo), private Blob store,
// environment variables and domain. Dry run by default: it prints every call and changes nothing.
//
//   node scripts/new-client.mjs --slug kim-lee --package full --owner kim@example.com --domain kimandlee.com
//   ...add --go to really create things (this creates billable resources).
//
// Options: --slug (lowercase, used for project/database names), --package limited|full,
//   --owner email[,email] (the couple), --domain (optional), --addons cards,sms (optional),
//   --tz America/Chicago (optional), --go.
// Reads .env.setup (git-ignored): VERCEL_TOKEN, VERCEL_TEAM_ID, NEON_API_KEY, NEON_ORG_ID (optional),
//   PLATFORM_ADMIN_EMAILS, GITHUB_REPO (default henksville/henskville-weddings), and the shared keys copied
//   into every client: RESEND_API_KEY, EMAIL_FROM_ADDRESS, TWILIO_* (only for packages with texts).
// Safe to run again: steps that already exist (project, database, store, domain) are found and reused.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

// ---------- arguments and settings ----------
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : true]);
  return acc;
}, []));
const GO = args.go === true;
const fail = (m) => { console.error(`\n✗ ${m}`); process.exit(1); };

if (existsSync(".env.setup")) {
  for (const line of readFileSync(".env.setup", "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const env = process.env;
const slug = String(args.slug || "");
if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug)) fail("--slug is required: lowercase letters, numbers and dashes, e.g. kim-lee");
const pkg = args.package === "full" ? "full" : args.package === "limited" ? "limited" : fail("--package must be limited or full");
const owners = String(args.owner || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
if (!owners.length || !owners.every((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))) fail("--owner needs the couple's email address(es)");
const domain = args.domain ? String(args.domain).toLowerCase() : "";
if (domain && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) fail("--domain should look like kimandlee.com");
const addons = args.addons ? String(args.addons) : "";
const tz = args.tz ? String(args.tz) : "America/Chicago";
const repo = env.GITHUB_REPO || "henksville/henskville-weddings";
const project = `wedding-${slug}`;
const texts = pkg === "full" || addons.split(",").map((x) => x.trim()).includes("sms");

if (GO) {
  for (const k of ["VERCEL_TOKEN", "VERCEL_TEAM_ID", "NEON_API_KEY", "PLATFORM_ADMIN_EMAILS", "RESEND_API_KEY", "EMAIL_FROM_ADDRESS"]) {
    if (!env[k]) fail(`${k} is missing. Put it in .env.setup.`);
  }
}

// ---------- API helpers ----------
const team = () => `teamId=${encodeURIComponent(env.VERCEL_TEAM_ID || "TEAM")}`;
async function call(label, service, method, path, body) {
  const base = service === "vercel" ? "https://api.vercel.com" : "https://console.neon.tech/api/v2";
  const shown = body ? JSON.stringify(body, (k, v) => (k === "value" && typeof v === "string" && v.length > 6 ? "•••" : v)) : "";
  console.log(`${GO ? "→" : "[dry run]"} ${label}\n    ${method} ${base}${path} ${shown}`);
  if (!GO) return null;
  const token = service === "vercel" ? env.VERCEL_TOKEN : env.NEON_API_KEY;
  const res = await fetch(base + path, {
    method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  if (!res.ok) return { error: res.status, data };
  return data;
}

// ---------- steps ----------
console.log(`\nNew client: ${slug} · package ${pkg}${addons ? ` + ${addons}` : ""} · owners ${owners.join(", ")}${domain ? ` · ${domain}` : ""}\n`);

// 1. Neon database (one project per client: their guest data stays separate and is easy to delete later).
let databaseUrl = "postgres://dry-run";
{
  const list = await call("Look for an existing Neon project", "neon", "GET", `/projects?search=${project}${env.NEON_ORG_ID ? `&org_id=${env.NEON_ORG_ID}` : ""}`);
  const found = list?.projects?.find((p) => p.name === project);
  if (found) {
    const uri = await call("Read its connection string", "neon", "GET", `/projects/${found.id}/connection_uri?database_name=neondb&role_name=neondb_owner&pooled=true`);
    if (uri?.error) fail(`Neon: ${JSON.stringify(uri.data)}`);
    if (uri) databaseUrl = uri.uri;
  } else {
    const made = await call("Create the Neon database", "neon", "POST", "/projects", {
      project: { name: project, region_id: "aws-us-east-2", pg_version: 17, ...(env.NEON_ORG_ID ? { org_id: env.NEON_ORG_ID } : {}) },
    });
    if (made?.error) fail(`Neon: ${JSON.stringify(made.data)}`);
    if (made) databaseUrl = made.connection_uris?.[0]?.connection_uri ?? fail("Neon did not return a connection string.");
  }
}

// 2. Vercel project linked to the shared repo.
let projectId = "prj_dry_run";
{
  const existing = await call("Look for an existing Vercel project", "vercel", "GET", `/v9/projects/${project}?${team()}`);
  if (existing && !existing.error) projectId = existing.id;
  else {
    const made = await call("Create the Vercel project", "vercel", "POST", `/v11/projects?${team()}`, {
      name: project, framework: "nextjs", gitRepository: { type: "github", repo },
    });
    if (made?.error) fail(`Vercel project: ${JSON.stringify(made.data)}`);
    if (made) projectId = made.id;
  }
}

// 3. Private Blob store for photos, scoped to this project (the site reads it with OIDC + BLOB_STORE_ID).
let storeId = "store_dry_run";
{
  const made = await call("Create the private Blob store", "vercel", "POST", `/storage/stores/blob?${team()}`, {
    name: `${project}-files`, access: "private", region: "iad1", projectId,
  });
  if (made?.error && made.error !== 409) fail(`Blob store: ${JSON.stringify(made.data)}`);
  if (made?.error === 409) console.log("    (a store with this name exists already; check BLOB_STORE_ID in Vercel)");
  else if (made) storeId = made.store?.id ?? storeId;
}

// 4. Environment variables. Secrets are generated here and never printed.
{
  const secret = () => randomBytes(32).toString("base64");
  const vars = {
    DATABASE_URL: databaseUrl,
    TOTP_ENCRYPTION_KEY: secret(),
    CRON_SECRET: randomBytes(24).toString("base64url"),
    ADMIN_OWNER_EMAILS: owners.join(","),
    PLATFORM_ADMIN_EMAILS: env.PLATFORM_ADMIN_EMAILS || "",
    HSK_PACKAGE: pkg,
    HSK_ADDONS: addons,
    NEXT_PUBLIC_SITE_TZ: tz,
    RESEND_API_KEY: env.RESEND_API_KEY || "",
    EMAIL_FROM_ADDRESS: env.EMAIL_FROM_ADDRESS || "",
    ...(domain ? { SITE_URL: `https://${domain}` } : {}),
    ...(storeId !== "store_dry_run" ? { BLOB_STORE_ID: storeId } : {}),
    ...(texts ? Object.fromEntries(["TWILIO_ACCOUNT_SID", "TWILIO_API_KEY_SID", "TWILIO_API_KEY_SECRET", "TWILIO_MESSAGING_SERVICE_SID"].map((k) => [k, env[k] || ""])) : {}),
  };
  // TOTP_ENCRYPTION_KEY must never change after the first deploy (it decrypts guest passwords), so it is not upserted.
  const existing = GO ? await call("Read existing variable names", "vercel", "GET", `/v9/projects/${projectId}/env?${team()}`) : null;
  const have = new Set((existing?.envs ?? []).map((e) => e.key));
  const body = Object.entries(vars).filter(([k, v]) => v !== "" && !(k === "TOTP_ENCRYPTION_KEY" && have.has(k)))
    .map(([key, value]) => ({ key, value, type: key.startsWith("NEXT_PUBLIC_") || key.startsWith("HSK_") ? "plain" : "sensitive", target: ["production", "preview"] }));
  const r = await call(`Set ${body.length} environment variables`, "vercel", "POST", `/v10/projects/${projectId}/env?upsert=true&${team()}`, body);
  if (r?.error) fail(`Environment variables: ${JSON.stringify(r.data)}`);
}

// 5. Domain (and www redirecting to it). The couple's DNS must point at Vercel afterwards.
if (domain) {
  for (const [name, extra] of [[domain, {}], [`www.${domain}`, { redirect: domain, redirectStatusCode: 308 }]]) {
    const r = await call(`Add ${name}`, "vercel", "POST", `/v10/projects/${projectId}/domains?${team()}`, { name, ...extra });
    if (r?.error && r.error !== 409) console.log(`    ! ${name}: ${JSON.stringify(r.data).slice(0, 200)}`);
  }
}

// 6. First production deploy from main.
{
  const [org, name] = repo.split("/");
  const r = await call("Deploy main to production", "vercel", "POST", `/v13/deployments?${team()}`, {
    name: project, project: projectId, target: "production", gitSource: { type: "github", org, repo: name, ref: "main" },
  });
  if (r?.error) console.log(`    ! Deploy did not start (${r.error}). Open the project in Vercel and press Redeploy.`);
}

console.log(`
${GO ? "Done." : "Dry run finished. Nothing was created. Add --go to run it for real."}
Next:
  1. ${domain ? `Point ${domain} at Vercel (the project's Domains page shows the DNS records).` : "Add the couple's domain later: Vercel > project > Domains."}
  2. Sign in at /admin with a PLATFORM_ADMIN_EMAILS address and set Settings > Look & feel from the couple's board.
  3. The couple signs in with ${owners[0]} and fills in Settings and Site content.
  4. Import their guest list, test with View as guest${pkg === "full" ? "" : " (Signature only) or a test party"}, then send invitations.
`);
