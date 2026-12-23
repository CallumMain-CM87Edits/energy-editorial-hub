# Editorial Hub 1.0.1 — V1 maintenance, 23 December 2026

Baseline: `energy-editorial-hub-main (2).zip` (SHA-256 `b4e37c992682d3fb2fcfe718e5c02c51ac1b2f8c5d8bf3cc94950f700d39adae`). Full original root `energy-editorial-hub-main/` is preserved. Extract and copy its contents to your repository root (where package.json lives), **not** as a second nested folder. No deleted files or schema migrations.

## Behaviour
Homepage research uses a normal GET form into /search and retains radar and watchlists. Optional `NEXT_PUBLIC_EV_COPILOT_URL` is an approved HTTPS sharing link set at build time, not required. Source updates display coarse states from existing feed_sync_state: last **recorded** status/time, not proof of last successful import; unknown if absent and delayed after two hours. Source errors contain no raw error body. The status endpoint is not a new public route; the existing radar/reports/search responses include only the coarse source states and times.

All EV article searches use D1. The old automatic and explicit WordPress REST fallback has been removed while the scheduled 403 is unresolved; older-than queries use actual published_iso before the chosen day (exclusive). Keep direct website links and the separate explicit Parliament/GOV.UK archive search, which is bounded and may be incomplete. Search uses case-lowered SQL substring matching, up to eight terms, exact computed category and substring author, before returning up to 40 articles. Category inference uses an SQL equivalent of the legacy rules (substring podcast matching); the query does not use FTS5 and may scan all indexed metadata. Returned rows are capped, not necessarily D1 rows read; check actual shared account quotas and keep full archive backfill paused. No claim to complete coverage or full-article reading. Empty results are not upstream failures; partial sources have separate warnings.

Filter known synthetic V1 scot-fmq-/uk-pmq-date IDs from confirmed D1 radar results; no database record is deleted. Existing source-derived events remain. The old inactive AI toggle is replaced with optional Copilot launch (no credentials exposed).

## Tests
Eight Node tests passed (in-memory SQLite, >1,500 fixture records, author/category/date, parameter binding, legacy schema, source-state labels, no WP fallback, no synthetic data fallback). TypeScript and Next.js production build passed. No live WordPress request was made. Browser launch blocked, so responsive controls need preview verification.

## Preview checklist
- Home research query navigates to /search with the query populated; test author/category links, an old-date filter, latest index, no matches and database unavailable.
- Confirm direct EV browser link is valid and no Hub server fetches WordPress. Test real D1 column names with read-only preview; the old schema.sql is a historical incompatible baseline, not a migration instruction.
- Confirm source error status is not represented as "current"; radar and reports still function if telemetry is unavailable. Known synthetic FMQ/PMQ placeholder rows are hidden.
- Check search and radar filters on a phone; if Copilot share URL configured, verify existing company permissions and link.

## Rollout and validation
1. Preserve a complete current branch/ZIP. Import to a new user-managed maintenance branch. Keep the existing Cloudflare project, environment variables, D1 binding, auth settings and known working build command. Do not create a second production deployment/scheduler.
2. Use Node.js 24 for the checks. Run `npm ci`, `npm run typecheck`, `npm run test:maintenance`, `npm run build`. The new lockfile captures the dependencies resolved during this build; no dependency declaration changes beyond version/test script.
3. Review changed files in the manifest, deploy a preview with isolated test data or controlled read-only test bindings, and check mobile (320/375/390px), desktop, roles and normal navigation. The production Next.js build and TypeScript checks passed. The browser test could not launch because the Chromium executable was missing in the local environment; live Cloudflare adapter, responsive rendering and real integration remain unverified.
4. Roll back by reverting the entire maintenance branch/commit or restoring the original ZIP and redeploying. No D1 migration or new secrets needed. Rollback does not undo user-created real bookings.
5. No GitHub or Cloudflare deployment, live requests, emails, production D1 writes, paid services or new schedules were performed by this release.

## Free-tier and security
No new infrastructure or paid dependencies. Existing Next-on-Pages is retained despite npm's deprecation notice; adapter migration and shared authentication hardening remain V2. Confirm existing working deployment configuration and securely configured shared AUTH_SECRET; do not change it in this quick release. Existing D1 and Workers free quotas still apply. Test against representative data and monitor real usage before promotion.
