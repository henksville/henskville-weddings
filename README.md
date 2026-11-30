# Henskville wedding sites

One codebase for every Henskville LLC wedding website client. Each client gets **their own deployment**:
their own Vercel project (from this repo), Neon database, private Blob store and domain. Guest data never
shares a database with another couple, and deleting a client after their hosting period is one project and one database.

## What is per client

| Where | What |
|---|---|
| Environment (set by `scripts/new-client.mjs`) | Package (`HSK_PACKAGE`, `HSK_ADDONS`), time zone, keys, owner emails |
| Admin → **Settings** | Couple names, dates, contact, domain, adults-only, restricted event, menu; **Look & feel** (theme colours, fonts, photos, videos) for Henskville support only |
| Admin → **Site content** | Story, events and chapters, bridal party, travel, attire, galleries, registry |

Packages (`src/lib/plans.ts`):

- **Essential** (`limited`, $1,000): password gate, RSVP with contact details confirmed, guest list, roles and audit log, content editor, email invitations, manual reminders and updates.
- **Signature** (`full`, $1,600): everything, plus meal choices, printed cards with mailing addresses, automatic reminders, texts, Stripe gifts, guest photo sharing and view as guest.

Features outside the package are hidden **and** return 404 on the server.

## Develop

```bash
npm install
npm run dev                                          # http://localhost:3000, embedded database in .data/
node --experimental-strip-types scripts/seed-demo.ts # demo couple + 25 fake guests (stop dev first)
npm test
npm run lint
npm run build
```

Try a package locally with `HSK_PACKAGE=limited` or `full` in `.env.local`.

### Sales demos

Two copies run side by side, each with its own database and the made-up demo couple:

```bash
node scripts/demo.mjs essential   # http://localhost:3001, guest AMABELL-DEMO, admin demo@theodunzesdesigns.com / Essential-Demo-2027
node scripts/demo.mjs signature   # http://localhost:3002, guest KWACART-DEMO, admin demo@theodunzesdesigns.com / Signature-Demo-2027
```

Demo mode (`DEMO_MODE=1`, set only by this script) adds the shared admin sign-in and switches off sending, admin changes, settings and content saves, and deletes. Never set it on a client site.

To start a demo fresh, stop it and delete `.data/demo-essential` or `.data/demo-signature`.

## New client

See [docs/new-client.md](docs/new-client.md). The short version:

```bash
node scripts/new-client.mjs --slug kim-lee --package full --owner kim@example.com --domain kimandlee.com        # dry run
node scripts/new-client.mjs --slug kim-lee --package full --owner kim@example.com --domain kimandlee.com --go   # for real
```

## Deploy

Every push to `main` runs CI and deploys **every** client project linked to this repo. Keep `main` releasable,
and check changes against the demo site first.

## Secrets

Copy `.env.example` to `.env.local` and `.env.setup.example` to `.env.setup`. Never commit real keys.
`TOTP_ENCRYPTION_KEY` must never change for a client after launch: it decrypts their guest passwords.
