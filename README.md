# Nibiru Hunt

**A new gamified entertainment layer for Nibiru / Beach, Please! festival attendees.**
Hackstage 2026 · Brand Partnerships challenge · Team Chillygence (Aaron Balázs, Roland Mureșan)

Brands pay for festival presence but can't measure what they get, organisers need numbers to sell renewals, and attendees spend a lot of time waiting between sets. Nibiru Hunt hides small 3D-printed astronaut statuettes with NFC tags across the festival site (200+ planned; the demo seed has 100). Each statuette is allocated to a brand. Attendees find it, tap it with our iOS app, play the brand's challenge, share an AI-generated video to their story, climb bronze → silver → gold and spend their points on rewards the brands fund. Every scan, completion and share shows up live on the brand's and the organiser's dashboard.

## Try it

| What | Where |
| --- | --- |
| Live dashboards (seeded demo data) | https://hackstage--hackstage-2026.europe-west4.hosted.app: the organiser view at `/organiser`, a brand view at `/brand/coca-cola` |
| iOS app | Build from [`ios/`](ios/README.md) with Xcode (iOS 17+). NFC needs a real iPhone. |
| Two printed statuettes with NFC tags | At our table, N50 in Nexus Hall |
| Clickable prototypes | Open [`prototypes/dashboards.html`](prototypes/dashboards.html) or [`prototypes/ios-screens.html`](prototypes/ios-screens.html) in a browser ([keys](prototypes/README.md)) |

## The flow

1. **Find**: the Map tab shows a hint area for each statuette, not the exact spot.
2. **Tap**: the app reads the statuette's NFC tag and calls `POST /api/scan`; the statuette screen opens with its brand and challenge.
3. **Play**: a new attendee's first (bronze) challenge is to follow the brand on Instagram and press Verify (`POST /api/complete`); silver is a short quiz about the brand (two questions on Vega, Coca-Cola's; three on Orion, Red Bull's); gold, the Video share, takes a selfie and plays a 15-second video of the attendee as the astronaut, set in the brand's world.
4. **Share**: one tap hands the video to Instagram Stories.
5. **Verify**: `POST /api/verify-share` awards the points and the tier (gold: +500), and the leaderboard moves.
6. **Redeem**: points from any statuette buy rewards the brands offer: drinks, merch, backstage upgrades.

The dashboards listen to Firestore, so a scan on stage shows up live on the projector.

## What is real in the demo, and what is simulated

- **Real:** the NFC scan, anonymous Firebase sign-in, the routes writing scans, completions, points and counters to Firestore in one transaction, the live dashboards, the hand-off to Instagram Stories, the Firestore rules.
- **Simulated:**
  - The personalised AI video is pre-rendered and bundled with the app, one per brand (`ios/StatuetteHunt/coca-cola-nibiru.mp4` for Vega, `red-bull-nibiru.mp4` for Orion). The design takes videos from an external generator API.
  - The share check and the follow check are stubs that return true (`web/lib/share-check.ts`).
  - Redeem opens a static pass and writes nothing.
  - The dashboards run on seeded demo data (`npm run seed`).

## Repository map

| Path | What |
| --- | --- |
| [`web/`](web/README.md) | Next.js (App Router, TypeScript) on Firebase App Hosting: the home page, `/organiser`, `/brand/[brandId]`, and the app's routes `POST /api/scan`, `POST /api/verify-share` and `POST /api/complete` |
| `web/contract/` | Document and route types, and the routes' decisions (`decideScan`, `decideVerifyShare`, `decideComplete`) as pure functions with no Firestore import |
| `contract/samples/` | One JSON per route answer, checked by both the web tests and the iOS tests |
| [`ios/`](ios/README.md) | SwiftUI app `StatuetteHunt`: onboarding and five tabs (Map, Collection, Scan, Leaderboard, Points) |
| `firestore.rules`, `firestore.indexes.json`, `firebase.json` | Clients only read; every write goes through the routes |
| [`prototypes/`](prototypes/README.md) | The two HTML prototypes the design was decided on |
| [`CONTEXT.md`](CONTEXT.md), `docs/research/` | Domain glossary and the research notes behind the technical choices |
| `.beads/` | Our issue tracker (Beads, `bd`) |

## Run it locally

**Web** (Node 22+), in `web/`:

```bash
npm install
npm run dev          # http://localhost:3000
npm run lint && npm run typecheck && npm test && npm run build
```

Running it against the Firestore emulator with seeded data is described in [`web/README.md`](web/README.md).

**iOS**, in `ios/`:

```bash
xcodebuild build -project StatuetteHunt.xcodeproj -scheme StatuetteHunt -destination 'platform=iOS Simulator,name=iPhone 15 Pro,OS=17.5'
xcodebuild test  -project StatuetteHunt.xcodeproj -scheme StatuetteHunt -destination 'platform=iOS Simulator,name=iPhone 15 Pro,OS=17.5'
```

## Privacy by design

Attendees sign in anonymously and give only a nickname and an age band. Brands and the organiser never see nicknames: they see counts, age bands as counts, and their own statuettes' numbers. The selfie is used once and never stored or sent.

## AI disclosure (Hackstage rule 5.2)

| Tool | What it did |
| --- | --- |
| Claude Code, Codex | Coding agents for the iOS app, the web dashboards and the prototypes. Their work went in through pull requests that the team merged. |
| Claude | The pitch deck, the demo video edit, the statuette photo edits, video keyframes and asset preparation |
| ElevenLabs | The 15-second reward videos (made from our own portraits and the astronaut render), and the demo video's narration and music |
| ChatGPT | The 3D statuette concept renders |
| Meshy.ai, Claude Fable 5.2 | Turning the renders into printable 3D models |

- **AI-generated:** the reward videos, the statuette renders and their 3D models, the demo video's narration and music.
- **AI-assisted:** the code, the prototypes, the pitch deck and the demo video edit.
- **Not AI:** the statuettes themselves (printed on a Bambu Lab P2S, with NFC tags) and the photos of them.

Every AI-generated video is labelled as such where it is shown.

Brand names and logos in the demo data are used only to show the hackathon prototype and do not imply any partnership or endorsement.

## Team

**Chillygence**: Aaron Balázs (captain) and Roland Mureșan · [www.chillygence.ro](https://www.chillygence.ro)
