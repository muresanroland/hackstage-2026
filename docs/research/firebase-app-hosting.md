# Hosting the Next.js app on Firebase App Hosting

Research for `hackstage-2026-afr.16`, checked against primary sources on 2026-12-12. Each fact carries its source. Anything not found in a primary source is listed under "Not verified".

The app in question: one Next.js app holding the brand dashboard, the organiser dashboard and two routes, `POST /api/scan` and `POST /api/verify-share`, called by the iOS app with the attendee's Firebase ID token. The data model is settled in `hackstage-2026-afr.13`.

## Answer in short

One App Hosting backend in `europe-west4` (Netherlands), the only European App Hosting region, with Firestore in the same region. The project must be on the Blaze plan. `minInstances: 1` in `apphosting.yaml` keeps one server instance warm for about 0.33 USD a day. The routes call `initializeApp()` with no arguments and get credentials from the backend's own service account, which is already allowed to use Firestore and Auth. Nothing in the settled data model is blocked by App Hosting.

## Billing plan

- App Hosting needs the Blaze (pay as you go) plan. The console asks for the upgrade when the first backend is created. [get-started](https://firebase.google.com/docs/app-hosting/get-started), [costs](https://firebase.google.com/docs/app-hosting/costs)
- Blaze keeps the no-cost quotas; only usage above them is billed. [pricing plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans)
- Firestore's no-cost quota is 50,000 reads, 20,000 writes and 20,000 deletes a day and 1 GiB stored, for one database per project. A listener costs one read per document added or updated in its result. [Firestore pricing](https://firebase.google.com/docs/firestore/pricing)
- Budget alerts only notify, they do not cap spend. [pricing plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans)

## Regions

- App Hosting offers six regions: `us-central1`, `us-east4`, `us-east5`, `asia-east1`, `asia-southeast1` and `europe-west4` (Netherlands). `europe-west4` is the only one in Europe. The region is chosen when the backend is created. [about App Hosting](https://firebase.google.com/docs/app-hosting/about-app-hosting)
- Firestore offers 13 European regions, among them `europe-west4` (Netherlands), `europe-west3` (Frankfurt) and `europe-central2` (Warsaw, the nearest to Romania), plus the multi-region `eur3` (Belgium and Netherlands). The location cannot be changed after the database is created. [Firestore locations](https://firebase.google.com/docs/firestore/locations)
- Pick `europe-west4` for both. Each route runs a Firestore transaction with several round trips from the server, so the server and the database belong in the same region; the Firestore docs recommend a regional location for lower write latency and for sitting next to other Google Cloud resources. Warsaw is nearer to the phones but would put every transaction across two regions. `eur3` costs more and writes slower, and the demo does not need its availability.
- `europe-west4` is a Tier 1 (cheaper) Cloud Run region; Warsaw and Frankfurt are Tier 2. [Cloud Run pricing](https://cloud.google.com/run/pricing)

## Keeping the app warm

- `apphosting.yaml` sits next to `package.json`. `runConfig.minInstances` is the "number of containers to always keep alive", default 0. Defaults for the rest: 1 CPU, 512 MiB, concurrency 80, `maxInstances` 100. [configure](https://firebase.google.com/docs/app-hosting/configure)

  ```yaml
  runConfig:
    minInstances: 1
    maxInstances: 2
  ```

- App Hosting serves the app from Cloud Run. Cloud Run "keeps at least the number of minimum instances running, even if they're not processing requests", to avoid slow container starts. [min instances](https://docs.cloud.google.com/run/docs/configuring/min-instances)
- Billing is request-based by default (`cpuAlwaysAllocated: false`). An idle minimum instance is billed at an idle rate: 0.0000025 USD per vCPU-second and 0.0000025 USD per GiB-second in Tier 1. [Cloud Run pricing](https://cloud.google.com/run/pricing)
- Cost of one idle instance at 1 vCPU and 512 MiB: (0.0000025 + 0.5 x 0.0000025) x 86,400 = about 0.33 USD a day, so about 1 USD for three days and about 10 USD for a month. Request time, builds and bandwidth at demo scale stay inside the no-cost quotas (180,000 vCPU-seconds, 2 million requests, 2,500 build minutes, 10 GiB out a month). [costs](https://firebase.google.com/docs/app-hosting/costs)
- With request-based billing the CPU is only allocated while a request is being processed, so a route must finish its Firestore transaction before it answers. Both routes already do. [billing settings](https://docs.cloud.google.com/run/docs/configuring/billing-settings)
- A rollout creates a new Cloud Run revision, which gets traffic only after it is verified healthy. [about App Hosting](https://firebase.google.com/docs/app-hosting/about-app-hosting) Do not deploy close to the stage demo, and make one real scan after the last deploy so the instance has its Firestore connection and Auth keys loaded (see "Not verified").

## Admin SDK credentials and the ID token

- On App Hosting the Admin SDK is initialised with no arguments; it uses Application Default Credentials and App Hosting sets `FIREBASE_CONFIG` for it. No key file, no secret. [Firebase SDKs on App Hosting](https://firebase.google.com/docs/app-hosting/firebase-sdks), [Admin setup](https://firebase.google.com/docs/admin/setup)

  ```ts
  import { initializeApp, getApps } from 'firebase-admin/app'
  import { getAuth } from 'firebase-admin/auth'
  import { getFirestore } from 'firebase-admin/firestore'

  if (!getApps().length) initializeApp()
  ```

- The backend runs as `firebase-app-hosting-compute@PROJECT_ID.iam.gserviceaccount.com`, created when App Hosting is first enabled, which "has permission to authenticate the Admin SDK with Application Default Credentials". [service accounts](https://firebase.google.com/docs/projects/service-accounts)
- The Firebase CLI grants that account `roles/firebase.sdkAdminServiceAgent` among its four roles ([firebase-tools source, `src/apphosting/backend.ts`](https://github.com/firebase/firebase-tools/blob/master/src/apphosting/backend.ts)). That role is "read and write access to Firebase products available in the Admin SDK" and includes `datastore.entities.*` and `firebaseauth.users.*`. [IAM Firebase roles](https://docs.cloud.google.com/iam/docs/roles-permissions/firebase) So Firestore transactions work with no extra IAM step.
- The Admin SDK bypasses security rules, which is what lets the routes write scans, completions, shares and counters while rules deny every client write.
- The iOS app gets the token from the signed-in (anonymous) user and sends it over HTTPS, for example as `Authorization: Bearer <token>`. The route verifies it and takes the attendee id from it: [verify ID tokens](https://firebase.google.com/docs/auth/admin/verify-id-tokens)

  ```ts
  // app/api/scan/route.ts
  export async function POST(request: Request) {
    const token = request.headers.get('authorization')?.replace('Bearer ', '')
    if (!token) return new Response(null, { status: 401 })
    let uid: string
    try {
      uid = (await getAuth().verifyIdToken(token)).uid
    } catch {
      return new Response(null, { status: 401 })
    }
    const { statuetteId } = await request.json()
    // one Firestore transaction with getFirestore(), then Response.json(...)
  }
  ```

- `verifyIdToken` checks format, expiry and signature. It does not check revocation, which the demo does not need. It needs the project id, which App Hosting supplies. [verify ID tokens](https://firebase.google.com/docs/auth/admin/verify-id-tokens)
- Route handlers run on the Node.js runtime by default and read the body with `request.json()`. [Next.js route.js](https://nextjs.org/docs/app/api-reference/file-conventions/route)
- `firebase-admin` 14.6.0 needs Node 22 or later ([npm registry](https://registry.npmjs.org/firebase-admin/latest), [Admin setup](https://firebase.google.com/docs/admin/setup)). App Hosting preselects the newest recommended Node runtime at backend creation; keep it. [get-started](https://firebase.google.com/docs/app-hosting/get-started)
- App Hosting supports Next.js 13.5 and later. [get-started](https://firebase.google.com/docs/app-hosting/get-started) Current versions on npm: `next` 16.5.1, `firebase` 13.5.0, `firebase-tools` 15.39.0.

## Server-rendered Admin SDK reads next to browser listeners

- Server side: a server component (the dashboard page) reads statuettes and brands with `getFirestore()` from `firebase-admin` and passes plain objects as props to a client component. The Admin SDK must never be imported from a client component.
- Mark the dashboard page `export const dynamic = 'force-dynamic'` so it is rendered at request time. A page that uses no request-time API is otherwise prerendered during the build, which would freeze the statuette data into the build and would need Firestore credentials inside the build. [Next.js caching, previous model](https://nextjs.org/docs/app/guides/caching-without-cache-components) Leave the Cache Components flag off; with it on, the `dynamic` option does not exist. [route segment config](https://nextjs.org/docs/app/api-reference/file-conventions/route-segment-config)
- Browser side: a client component (`'use client'`) initialises the web SDK and listens with `onSnapshot` to the counters document and to the brand's shares query. [listen](https://firebase.google.com/docs/firestore/query-data/listen)
- On App Hosting the web SDK can also be initialised with no arguments: App Hosting sets `FIREBASE_WEBAPP_CONFIG` during the build and the SDK's postinstall script picks it up. With pnpm the postinstall script has to be allowed. [Firebase SDKs on App Hosting](https://firebase.google.com/docs/app-hosting/firebase-sdks) For local development, either set that variable at install time or pass the web app config object to `initializeApp(config)`; pasting the config object into the client code works in both places and is the least to set up.
- The dashboards have no login, and the rules let anyone read counters and shares, so the browser needs no sign-in for its listeners.
- Not needed: `FirebaseServerApp`, which exists to run server code as the signed-in user. [SSR apps](https://firebase.google.com/docs/web/ssr-apps)
- The built-in Next.js image optimisation is off by default on App Hosting, so the bundled brand logos are served as they are. [FAQ](https://firebase.google.com/docs/app-hosting/troubleshooting)

## Deploys

Two ways; both run the same build (Cloud Build, then a new Cloud Run revision behind Cloud CDN).

- GitHub connection: at backend creation, connect the repository, set the app's root directory (the folder holding `package.json`) and the live branch. Every push to the live branch starts a rollout. A manual rollout is `firebase apphosting:rollouts:create BACKEND_ID --git-branch BRANCH`. The console can roll back to an earlier build at once without rebuilding. [get-started](https://firebase.google.com/docs/app-hosting/get-started), [rollouts](https://firebase.google.com/docs/app-hosting/rollouts)
- CLI from local source (firebase-tools 14.4.0 or later): `firebase init apphosting` writes an `apphosting` block into `firebase.json`, then `firebase deploy` (or `firebase deploy --only apphosting:BACKEND_ID`) uploads the source and builds it. The first deploy to a region needs Project Owner. A GitHub connection can be added later. [alt-deploy](https://firebase.google.com/docs/app-hosting/alt-deploy)
- Pick the GitHub connection: set once, then every merge to the live branch deploys with no command, and rollback is one click.
- The backend's address has the form `BACKEND_ID--PROJECT_ID.REGION.hosted.app`; the first deploy can take about five minutes before the address works. [get-started](https://firebase.google.com/docs/app-hosting/get-started)
- How long a rollout takes is not stated anywhere in the docs. See "Not verified".
- App Hosting rollouts deploy the app only. Rules and indexes go out separately with the CLI (below).

## What to switch on in the console

- Blaze plan on the project.
- Firestore: Databases & Storage > Firestore > Create database, Standard edition, the default database, location `europe-west4`, production mode (denies all client reads and writes until the rules are deployed; the Admin SDK still works). [Firestore quickstart](https://firebase.google.com/docs/firestore/quickstart)
- Anonymous sign-in: Security > Authentication > Sign-in method, enable Anonymous. Automatic clean-up of anonymous accounts needs the Identity Platform upgrade; leave it off. [anonymous auth on Apple platforms](https://firebase.google.com/docs/auth/ios/anonymous-auth)
- iOS app: project overview > Add app > iOS+, enter the bundle ID (it cannot be changed later), Register app, download `GoogleService-Info.plist` and add it to the root of the Xcode project for all targets. Add `https://github.com/firebase/firebase-ios-sdk` with Swift Package Manager (FirebaseAuth and FirebaseFirestore), call `FirebaseApp.configure()` at launch, then `Auth.auth().signInAnonymously`. Needs Xcode 26.2 or later and iOS 15 or later. [iOS setup](https://firebase.google.com/docs/ios/setup), [anonymous auth](https://firebase.google.com/docs/auth/ios/anonymous-auth)
- App Hosting backend: Hosting & Serverless > App Hosting > Get started; region `europe-west4`, GitHub repository, root directory, live branch, and a new Firebase web app (this is what gives the browser its config). [get-started](https://firebase.google.com/docs/app-hosting/get-started)
- Not needed: Cloud Functions, Storage, Hosting (classic), Analytics, App Check, any secret in Secret Manager.

## Security rules and the composite index

- `firebase.json` at the repo root points at the two files: [CLI reference](https://firebase.google.com/docs/cli)

  ```json
  {
    "firestore": {
      "rules": "firestore.rules",
      "indexes": "firestore.indexes.json"
    }
  }
  ```

- `firestore.indexes.json` holds the one composite index, shares by brand and newest first (use the real name of the share's time field): [index definition reference](https://firebase.google.com/docs/reference/firestore/indexes)

  ```json
  {
    "indexes": [
      {
        "collectionGroup": "shares",
        "queryScope": "COLLECTION",
        "fields": [
          { "fieldPath": "brandId", "order": "ASCENDING" },
          { "fieldPath": "time", "order": "DESCENDING" }
        ]
      }
    ]
  }
  ```

- `firebase deploy --only firestore` deploys the rules and the indexes together; `--only firestore:rules` deploys the rules alone. The rules in the repo overwrite whatever is in the console. [manage and deploy rules](https://firebase.google.com/docs/rules/manage-deploy), [CLI reference](https://firebase.google.com/docs/cli)
- Rules take "several minutes to fully propagate". An index takes at least a few minutes to build, even on an empty database. A query without its index fails with an error that links to the console page that creates it. [manage and deploy rules](https://firebase.google.com/docs/rules/manage-deploy), [indexing](https://firebase.google.com/docs/firestore/query-data/indexing) Deploy both early, not on demo morning.

## Shortest setup checklist

1. Create the Firebase project and move it to the Blaze plan; set a budget alert.
2. Create the Firestore database: Standard edition, default database, `europe-west4`, production mode.
3. Enable Anonymous under Authentication > Sign-in method.
4. Register the iOS app with its bundle ID and put `GoogleService-Info.plist` in the Xcode project.
5. In the repo: add `apphosting.yaml` (`minInstances: 1`) next to the Next.js `package.json`, and `firebase.json`, `firestore.rules`, `firestore.indexes.json` at the root.
6. Run `firebase deploy --only firestore` (rules and the shares index).
7. Create the App Hosting backend in `europe-west4`, connected to the GitHub repository, with the app's root directory and live branch; let the first rollout finish.
8. Run the seed, open both dashboards, and make one real scan from the iOS app against the hosted address.
9. Before the stage demo: no deploys, and one warm-up scan.

## Not verified

- How long a rollout takes. No Firebase page states it. The costs page's own example assumes 8 minutes per build, and get-started says the first address can take about five minutes. Plan on 5 to 10 minutes and time the first one.
- That an idle minimum instance is never replaced. Cloud Run says idle instances, minimum ones included, "can be shut down at any time" (it then starts another), so `minInstances: 1` makes a cold start very unlikely, not impossible. [billing settings](https://docs.cloud.google.com/run/docs/configuring/billing-settings)
- Whether the new revision of a rollout has its warm instance before it takes traffic. Cloud Run starts revision-level minimum instances on deployment, but the App Hosting docs do not say how they apply `minInstances`. Hence: no deploys near the demo.
- That the first request on a warm instance is as fast as later ones. The Admin SDK opens its Firestore connection and fetches the Auth public keys on first use; this is reasoning, not a documented figure. Hence the warm-up scan.
- Whether the Cloud Run no-cost quota offsets the idle charge. The pricing page bases the free tier on active pricing. Assume the full 0.33 USD a day.
- The compute service account's roles come from the firebase-tools source, not from a docs page; the docs only say the account can authenticate the Admin SDK. After creating the backend in the console, confirm in IAM that it holds "Firebase Admin SDK Administrator Service Agent".
- Whether the address of a `europe-west4` backend reads `europe-west4.hosted.app`; the docs only show a `us-central1` example.
- Network latency from Romania to `europe-west4` was not measured.
