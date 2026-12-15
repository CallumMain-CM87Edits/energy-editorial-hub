# Energy Editorial Hub

Internal editorial radar, parliamentary scrutiny tracker, and published coverage lookup for Energy Voice.

## Overview
- **Editorial Radar (`/`)**: Tracks upcoming and previous items across UK Parliament, Scottish Parliament, and Welsh Parliament (Senedd Cymru), grouped by timeline with a shared desk watch list, browser subscription alerts, direct stream/source links, and a **Latest Reports** section.
- **Article Search (`/search`)**: Searches published articles and surfaces the most recent 10 results with author, excerpt, publication date, and direct link.
- **Live Cost & Data (`/cost-and-data`)**: Role-restricted telemetry view for `ADMIN` accounts.

## Search Engine & Crawler Visibility
- `public/robots.txt` blocks search engine crawlers (`Disallow: /`) and `app/layout.tsx` sets `robots: { index: false, follow: false }` so the internal hub is not indexed by search engines.
