# Energy Editorial Hub

Internal editorial radar, parliamentary scrutiny tracker, and published coverage lookup for Energy Voice.

## Overview
- **Editorial Radar (`/`)**: Tracks upcoming and previous items across UK Parliament, Scottish Parliament, and Welsh Parliament (Senedd Cymru), grouped by timeline with a shared desk watch list, browser subscription alerts, and direct stream/source links.
- **Latest Reports (`/reports`)**: Lists and paginates live policy papers and committee/parliamentary publications with parliament filters and search.
- **Article Search (`/search`)**: Searches published articles and surfaces the most recent 10 results with author, excerpt, publication date, and direct link.

## Search Engine & Crawler Visibility
- `public/robots.txt` blocks search engine crawlers (`Disallow: /`) and `app/layout.tsx` sets `robots: { index: false, follow: false }` so the internal hub is not indexed by search engines.
