# web

The Next.js app (App Router, TypeScript) of the festival scavenger hunt: the organiser dashboard at `/organiser` the brand dashboard at `/brand/[brandId]`, and the attendee app's routes `POST /api/scan` and `POST /api/verify-share`. Hosted on Firebase App Hosting (`apphosting.yaml`). Needs Node 22 or later.

## Commands

Run them in `web/`.

```bash
npm install        # once
npm run dev        # development server on http://localhost:3000
npm run lint       # ESLint
npm run typecheck  # route types, then tsc
npm test           # Vitest, once (all but the rules tests)
npm run test:rules # the Firestore rules tests, on the emulator
npm run build      # production build
npm start          # serve the production build
```

## Contract

`contract/types.ts` holds the types of every Firestore document and of both routes' bodies and answers. `contract/decide.ts` holds the routes' decisions: `decideScan` and `decideVerifyShare` take the documents a route read and return what to write and what to answer, with no Firestore import. Times are a `Date` in a document (Firestore stores a Timestamp) and an ISO 8601 string in route JSON. `contract/decide.test.ts` also checks that each file in `../contract/samples/` is the answer the logic gives.

The routes (`app/api/scan/route.ts`, `app/api/verify-share/route.ts`) only verify the token, read the documents in one transaction, call the decision and write what it returns; their shared pieces are in `lib/routes.ts`. The share check is `lib/share-check.ts`, a stub that returns true. The counter documents must exist (the seed creates them): a route increments them with `update`.

## Firebase

- Browser: the web SDK's config comes from the `NEXT_PUBLIC_FIREBASE_*` variables (`lib/firebase-web.ts`). Copy `.env.example` to `.env.local` and fill it in from the Firebase console. The build passes without them.
- Server: the Admin SDK is initialised with no arguments (`lib/firebase-admin.ts`). On App Hosting it gets its credentials from the backend's service account; anywhere else it uses Application Default Credentials.
- The Firestore rules and indexes live at the repo root (`firebase.json`, `firestore.rules`, `firestore.indexes.json`).
- Rules tests: `firestore-rules.test.ts`, run by `npm run test:rules`. It starts the Firestore emulator under the `demo-hackstage` project (no real project or credentials needed), runs the tests and stops it. Needs the Firebase CLI (`npm install -g firebase-tools`) and Java 21 or later.

## Festival map

`public/festival-map.png` (3720 x 2960), with the same file at `assets/festival-map.png` for the iOS app, is drawn by `drawSite()` in `prototypes/dashboards.html` at 4 times its 930 x 740 canvas. To make it again, remove or rename both images, then run in `web/` (needs Google Chrome; set `CHROME` to its binary if it is not in `/Applications`):

```bash
node scripts/render-festival-map.mjs
```

The script never overwrites: it stops if either image exists.
