# Changelog

## 1.0.1 — 2026-12-23 – V1 maintenance

- Homepage indexed archive search and optional existing Copilot launch link.
- Safe coarse source-update status showing last recorded result, not freshness guarantees; partial source failures and real empty states.
- Removed Hub-side WordPress fetching, including automatic empty-result fallback. Older search uses local D1 date filtering. User-initiated EnergyVoice.com search link remains.
- Bind query parameters; filter metadata, author/category/date before 40-result cap; supports actual V1 published_at and legacy published_iso schemas. Full scans may still count reads; no FTS/migration.
- Omit known V1-generated PMQ/FMQ IDs from confirmed radar (no database deletion). Real API-derived meetings remain. Fix UI's inactive AI toggle by replacing it with an optional authorised Copilot handoff.
- Mobile research controls, clearer errors, no integration or shared session change.
- Added lockfile, maintenance tests and release notes.
