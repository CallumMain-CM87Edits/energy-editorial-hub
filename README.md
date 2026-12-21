# Energy Editorial Hub (v29 — OpenNext + Patched Dependencies)

Next.js App Router frontend configured for Cloudflare Workers via OpenNext (`@opennextjs/cloudflare`), backed by shared Cloudflare D1 (`DB`).

## Included in This Package
- `package.json`: Bumps `next` to `15.5.31` (addressing `CVE-2025-66478` / Next.js 15.5 LTS advisories) and adds `@opennextjs/cloudflare` (`^1.17.1`) with `opennextjs-cloudflare` build/deploy scripts.
- `open-next.config.ts`: Minimal OpenNext Cloudflare config.
- `wrangler.jsonc`: Worker entry (`.open-next/worker.js`), assets (`.open-next/assets`), `nodejs_compat`, and shared D1 `DB` binding.
- `app/search/page.tsx`, `app/api/search/route.ts`, `lib/d1-store.ts`, `lib/editorial-hub.tsx`, `app/page.tsx`, `app/reports/page.tsx`, `app/globals.css`, `app/layout.tsx`, `public/robots.txt`.

## Note on `@cloudflare/next-on-pages`
- `lib/d1-store.ts` still imports `getRequestContext` from `@cloudflare/next-on-pages`; when switching your Cloudflare build command to `npx opennextjs-cloudflare build`, update `getD1Binding()` to use `getCloudflareContext()` from `@opennextjs/cloudflare` and remove `@cloudflare/next-on-pages` from your repo.
