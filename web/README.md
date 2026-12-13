# web

The Next.js app (App Router, TypeScript) of the festival scavenger hunt: a home page at `/` with a card per dashboard, the organiser dashboard at `/organiser`, the brand dashboard at `/brand/[brandId]`, and the attendee app's routes `POST /api/scan`, `POST /api/verify-share` (a Video share) and `POST /api/complete` (a Follow, or a Quiz with its answers). Hosted on Firebase App Hosting (`apphosting.yaml`). Needs Node 22 or later.

## Commands

Run them in `web/`.

```bash
npm install        # once
npm run dev        # development server on http://localhost:3000
npm run lint       # ESLint
npm run typecheck  # route types, then tsc
npm test           # Vitest, once (all but the rules tests)
npm run test:rules # the Firestore rules tests, on the emulator
npm run seed       # the seeded festival (see Seed below)
npm run build      # production build
npm start          # serve the production build
```

## Dashboards

`/brand/[brandId]` is a server component that reads the brand and its statuettes with the Admin SDK and hands plain objects to a client component (`app/brand/[brandId]/brand-dashboard.tsx`), which listens with the web SDK to `counters/{brandId}` and to the brand's 20 newest `shares`. A number that changes flashes, the scanned statuette's glow pulses, a new share row flashes. The header shows `public/logos/<brandId>.svg` (or `.png` when there is no SVG) when it exists, else the brand's name (`lib/logos.ts`). A new logo goes in `public/logos` and in the list `LOGOS` in `lib/logos.ts`; server code never reads `public/` from disk, because the traced files would stop the App Hosting build from copying the rest of `public/`. `/` (`app/page.tsx`) links to `/organiser` and has a card per document in `brands`, with the same logo or name.

`/organiser` is laid out the same way: a server component reads every brand and statuette, and a client component (`app/organiser/organiser-dashboard.tsx`) listens to the whole `counters` collection. The four numbers come from `counters/festival`; "Scans by brand" has one row per brand and the organiser's own statuettes as "Organiser (unallocated)"; the map shows every statuette's glow and a scan count only for the 10 most scanned; the "Statuettes" table (most scans first) scrolls inside its card, and a row flashes when its scans or completions change. The sums and the sort are in `lib/organiser.ts`. The Brand tab opens Coca-Cola's dashboard.

Clicking the map card on either dashboard opens it in a large modal (`ZoomableMap` in `components/dashboard.tsx`, a native `<dialog>`): scroll or pinch to zoom (up to 10 times), double-click to zoom in on a spot (shift + double-click zooms out), drag to move, +, -, Fit and Close (or Esc). The map cannot be dragged off the screen, counts and labels keep their size while zooming, and the live updates keep landing while it is open. On the organiser's map every scan count shows from 2 times zoom on. The zoom and drag maths is in `lib/map-view.ts`; no map library.

On both maps (`FestivalMap`, laid out by `lib/map.ts`) a glow is 7 to 22 percent of the map's width on a brand's map and shrinks by the square root of 18 over the number of statuettes above 18, so the organiser's 100 glows show where the heat is instead of one pink field. Every glow is drawn under every dot and count. A count goes below its dot, else above, right or left, the first place where it overlaps no count already placed (most scanned first) and no other counted dot; when none is free it goes below anyway, so no count is hidden. In the modal the placement is done for the counts' size at the current zoom.

The pieces both dashboards use are in `components/dashboard.tsx`, the look in `app/dashboard.css` (from `prototypes/dashboards.html`). Shown full screen on a projector at 1920 x 1080.

To see them on the emulator: start it (`firebase emulators:start --only firestore --project demo-hackstage` at the repo root), seed it (see Seed), then run `npm run dev` with `FIRESTORE_EMULATOR_HOST` and `GCLOUD_PROJECT` set for the server and the two `NEXT_PUBLIC_*` variables in Firebase below for the browser, and open `/brand/coca-cola` or `/organiser`.

## Contract

`contract/types.ts` holds the types of every Firestore document and of every route's body and answer, and the lists of tiers and age bands (`TIERS`, `AGE_BANDS`). `contract/decide.ts` holds the routes' decisions: `decideScan`, `decideVerifyShare` and `decideComplete` take the documents a route read and return what to write and what to answer, with no Firestore import. Times are a `Date` in a document (Firestore stores a Timestamp) and an ISO 8601 string in route JSON. `contract/decide.test.ts` also checks that each file in `../contract/samples/` is the answer the logic gives.

The routes (`app/api/scan/route.ts`, `app/api/verify-share/route.ts`, `app/api/complete/route.ts`) only verify the token, read the documents in one transaction, call the decision and write what it returns; their shared pieces are in `lib/routes.ts`. The share check and the follow check are in `lib/share-check.ts`, stubs that return true. A challenge completes only when the app can run it: a Video share with its `video`, a Follow with its `instagram` account, a Quiz with its `quiz` questions (the seed gives all three to Vega, Coca-Cola's, and to Orion, Red Bull's: a Follow, a quiz of two questions on Vega and three on Orion, and a Video share); a Quiz's answers stay on the server, and wrong ones answer 409 `wrong_answers`. The counter documents must exist (the seed creates them): a route increments them with `update`.

## Firebase

- Browser: the web SDK's config comes from the `NEXT_PUBLIC_FIREBASE_*` variables (`lib/firebase-web.ts`). Copy `.env.example` to `.env.local` and fill it in from the Firebase console. The build passes without them. On App Hosting they come from the `env` block of `apphosting.yaml`, at build time and at run time. To make the dashboards listen to the emulator, set `NEXT_PUBLIC_FIREBASE_PROJECT_ID` to the emulator's project and `NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST` to its `host:port` (both are read at build time, so restart `npm run dev` after changing them).
- Server: the Admin SDK is initialised with no arguments (`lib/firebase-admin.ts`). On App Hosting it gets its credentials from the backend's service account; anywhere else it uses Application Default Credentials.
- The Firestore rules and indexes live at the repo root (`firebase.json`, `firestore.rules`, `firestore.indexes.json`).
- Rules tests: `firestore-rules.test.ts`, run by `npm run test:rules`. It starts the Firestore emulator under the `demo-hackstage` project (no real project or credentials needed), runs the tests and stops it. Needs the Firebase CLI (`npm install -g firebase-tools`) and Java 21 or later.

## Seed

`npm run seed -- --demo <nickname>` puts the seeded festival in Firestore with the Admin SDK (decided in hackstage-2026-afr.15): brands, 100 statuettes, hints, counters, 20 share rows per brand, 3,000 leaderboard entries, rewards, and the demo attendee's documents. Every run gives the same database: it first removes the last seed and what a rehearsal wrote (scans, completions, shares, the leaderboard, "my statuette" documents); real attendees keep only their nickname and age band.

- `--demo <nickname>`: the one attendee with that nickname becomes the demo attendee (450 points, silver on Vega, bronze on Orion with its quiz next). None or more than one is an error and nothing is written. Without it, the seed says no demo attendee was set.
- `--dry-run`: prints the totals and the demo attendee's ranks with 450 and 950 points, and writes nothing.
- `scripts/seed-data.ts` generates everything as a pure function with a fixed random seed and checks its own numbers (`checkSeed`); the script stops if a check fails. Tests: `scripts/seed-data.test.ts`.
- Against the emulator: set `FIRESTORE_EMULATOR_HOST` (and `GCLOUD_PROJECT` to the emulator's project, so the dashboards read the same data), or run it under `firebase emulators:exec --only firestore --project demo-hackstage "npm run seed -- --demo <nickname>"`.
- Runs TypeScript with Node itself: needs Node 22.18 or later.

## Festival map

`public/festival-map.png` (3720 x 2960), with the same file at `assets/festival-map.png` for the iOS app, is drawn by `drawSite()` in `prototypes/dashboards.html` at 4 times its 930 x 740 canvas. To make it again, remove or rename both images, then run in `web/` (needs Google Chrome; set `CHROME` to its binary if it is not in `/Applications`):

```bash
node scripts/render-festival-map.mjs
```

The script never overwrites: it stops if either image exists.
