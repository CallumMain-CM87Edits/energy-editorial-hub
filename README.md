# Energy Editorial Hub (v27)

Next.js App Router (Edge) frontend for Cloudflare Pages (`editorial.evbooking.link`), backed by shared Cloudflare D1 (`DB`).

## What Changed in v27
- **Author display & search on `/search`:** Renders `By <authorName>` on EnergyVoice.com Coverage cards and adds an author filter input alongside a dynamic EV category dropdown.
- **Accurate Energy Voice categories:** Normalizes `Podcast` episodes (no longer collapsed into `Policy & Regulation`) and falls back cleanly when `author_name` is not yet added to `ev_articles`.
- **URL hardening:** Validates `https:`/`http:` URLs before rendering article links or thumbnails.

## Security & Dependency Notes
- Upgrade `next` and `react` in `package.json` to patched releases (e.g., `15.5.31` LTS or `16.5.2` LTS) and keep `robots.txt` / `noindex` headers active.
