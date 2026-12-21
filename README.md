# Energy Editorial Hub (v28)

Next.js App Router (Edge) frontend for Cloudflare Pages (`editorial.evbooking.link`), backed by shared Cloudflare D1 (`DB`).

## What Changed in v28
- **Idle Radar & Reports on initial `/search` load:** Radar Events and Reports & Filings default to empty (`0` results) until a search query, author filter, or category filter is run, reducing unnecessary D1 reads.
- **Older Energy Voice Archive (Approach 1):** Added an opt-in **Search Older EV Archive (>12m)** button and `before` date selector calling WordPress REST (`/wp-json/wp/v2/posts` with `/wp-json/wp/v2/search` fallback) under a timeout guard.
- **Historical Gov & Parliament Archive (Approach 4):** Added an opt-in **Search Gov & Parliament Archive** button and `fromDate` selector querying UK Parliament Committees API and GOV.UK Search API on demand.
- **Preserved from v27:** Author display (`By ...`), author search/filter, dynamic EV category dropdown with `Podcast` normalization, and HTTPS URL checks.

## Security & Dependency Notes
- Upgrade `next` and `react` in `package.json` to patched releases (e.g., `15.5.31` LTS or `16.5.2` LTS) and keep `robots.txt` / `noindex` headers active.
