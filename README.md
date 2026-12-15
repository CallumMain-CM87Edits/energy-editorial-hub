# Energy Editorial Hub (`editorial.evbooking.link`)

Standalone Cloudflare Pages application for Energy Voice editorial teams, deployed on `editorial.evbooking.link`.

## Cloudflare Pages Build Settings
- **Build command:** `npx --legacy-peer-deps @cloudflare/next-on-pages@1`
- **Build output directory:** `.vercel/output/static`
- **Root directory:** `/`
- **Environment variables / secrets:**
  - `NODE_VERSION` = `20`
  - `AUTH_SECRET` = *(same secret as `evbooking.link` so `dct_session` cookies on `.evbooking.link` verify automatically)*
