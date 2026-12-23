# Energy Editorial Hub V1 — 1.0.1

**Maintenance update, 23 December 2026.** Existing standalone Next.js App Router UI and D1 reader; the separate Editorial Feed Syncer owns ingestion. No database migration, new dependency, Worker, paid service or change to shared login. See [maintenance release notes](docs/MAINTENANCE_2026-12-23.md) and [changelog](CHANGELOG.md).

## Run and deploy
Keep the working Cloudflare project configuration and the current DB binding and shared session settings. This source archive contains `@cloudflare/next-on-pages` and `next.config.ts`; it does **not** contain an OpenNext adapter, OpenNext configuration or Wrangler deployment configuration. Earlier README text claimed those files were included, but they were absent from the supplied baseline. Do not switch deployment adapters as part of this release. The user controls GitHub and manual deployment.

```sh
npm ci
npm run typecheck
npm run test:maintenance
npm run build
```

Use Node.js 24 for the maintenance tests (built-in SQLite). No production data or upstream credentials needed. Tests and local builds passed; a local browser launch was blocked by the missing Chromium binary. Test a Cloudflare preview using isolated/read-only fixtures before promoting.

Optional build-time variable: `NEXT_PUBLIC_EV_COPILOT_URL` = the approved sharing URL of the existing Copilot Studio agent. Leave it unset if unavailable; the button will not appear. No AI API or new licence is introduced. Never set a credential or secret in this public variable.

## Historical baseline notes
The supplied README's historical text is retained below for provenance, not deployment instructions. Its OpenNext inventory is not present in the supplied ZIP.

# Energy Editorial Hub V1

Next.js App Router frontend configured for Cloudflare Workers via OpenNext (`@opennextjs/cloudflare`), backed by shared Cloudflare D1 (`DB`).

## Included in This Package
- `package.json`: Bumps `next` to `15.5.31` (addressing `CVE-2025-66478` / Next.js 15.5 LTS advisories) and adds `@opennextjs/cloudflare` (`^1.17.1`) with `opennextjs-cloudflare` build/deploy scripts.
- `open-next.config.ts`: Minimal OpenNext Cloudflare config.
- `wrangler.jsonc`: Worker entry (`.open-next/worker.js`), assets (`.open-next/assets`), `nodejs_compat`, and shared D1 `DB` binding.
- `app/search/page.tsx`, `app/api/search/route.ts`, `lib/d1-store.ts`, `lib/editorial-hub.tsx`, `app/page.tsx`, `app/reports/page.tsx`, `app/globals.css`, `app/layout.tsx`, `public/robots.txt`.

## Note on `@cloudflare/next-on-pages`
- `lib/d1-store.ts` still imports `getRequestContext` from `@cloudflare/next-on-pages`; when switching your Cloudflare build command to `npx opennextjs-cloudflare build`, update `getD1Binding()` to use `getCloudflareContext()` from `@opennextjs/cloudflare` and remove `@cloudflare/next-on-pages` from your repo.
