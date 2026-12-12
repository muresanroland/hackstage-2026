# web

The Next.js app (App Router, TypeScript) of the festival scavenger hunt: the organiser dashboard at `/organiser` and the brand dashboard at `/brand/[brandId]`. Hosted on Firebase App Hosting (`apphosting.yaml`). Needs Node 22 or later.

## Commands

Run them in `web/`.

```bash
npm install        # once
npm run dev        # development server on http://localhost:3000
npm run lint       # ESLint
npm run typecheck  # route types, then tsc
npm test           # Vitest, once
npm run build      # production build
npm start          # serve the production build
```

## Firebase

- Browser: the web SDK's config comes from the `NEXT_PUBLIC_FIREBASE_*` variables (`lib/firebase-web.ts`). Copy `.env.example` to `.env.local` and fill it in from the Firebase console. The build passes without them.
- Server: the Admin SDK is initialised with no arguments (`lib/firebase-admin.ts`). On App Hosting it gets its credentials from the backend's service account; anywhere else it uses Application Default Credentials.
- The Firestore rules and indexes live at the repo root (`firebase.json`, `firestore.rules`, `firestore.indexes.json`).

## Festival map

`public/festival-map.png` (3720 x 2960), with the same file at `assets/festival-map.png` for the iOS app, is drawn by `drawSite()` in `prototypes/dashboards.html` at 4 times its 930 x 740 canvas. To make it again, remove or rename both images, then run in `web/` (needs Google Chrome; set `CHROME` to its binary if it is not in `/Applications`):

```bash
node scripts/render-festival-map.mjs
```

The script never overwrites: it stops if either image exists.
