# StatuetteHunt (iOS)

The attendee's app: SwiftUI, iOS 17 or later, iPhone only, portrait. It signs the attendee in anonymously, shows onboarding (nickname and age band) when `attendees/<attendee id>` does not exist, then the five tabs: Map, Collection, Scan, Leaderboard, Points.

## Open, build, test

Open `StatuetteHunt.xcodeproj` in Xcode (the first open downloads the Firebase iOS SDK, which takes a few minutes), or from this folder:

```bash
xcodebuild build -project StatuetteHunt.xcodeproj -scheme StatuetteHunt \
  -destination 'platform=iOS Simulator,name=iPhone 15 Pro,OS=17.5'

xcodebuild test -project StatuetteHunt.xcodeproj -scheme StatuetteHunt \
  -destination 'platform=iOS Simulator,name=iPhone 15 Pro,OS=17.5'
```

The destination pins iOS 17.5, the app's lowest supported iOS. Without the OS, xcodebuild looks for an iPhone 15 Pro on the newest installed runtime and stops when there is none. If the 17.5 runtime is missing, install it with `xcodebuild -downloadPlatform iOS -buildVersion 17.5`.

The Simulator build needs no development team. Running on an iPhone uses the team set in the StatuetteHunt target (`DEVELOPMENT_TEAM = 5L7SMAFLQM`, the paid Apple Developer account, Signing & Capabilities); automatic signing makes the profile with the NFC capability. To build from the command line add `-allowProvisioningUpdates` and `-destination 'platform=iOS,id=<UDID>'`; `xcrun devicectl list devices` gives the UDID. NFC only works on an iPhone.

## Firebase: `GoogleService-Info.plist`

`StatuetteHunt/GoogleService-Info.plist` is the real file of the iOS app registered in Firebase project `hackstage-2026` with the bundle id below. It is committed on purpose: its API key ships inside the app anyway, the Firestore rules guard the data, and the key is restricted to the bundle id `com.hackstage.statuettehunt` in Google Cloud (APIs & Services > Credentials). If the iOS app is ever re-registered, download the new file from the Firebase console (Project settings > Your apps) and replace this one.

## Where things are set

| What | Where |
| --- | --- |
| Bundle id (`com.hackstage.statuettehunt`) | Build setting `PRODUCT_BUNDLE_IDENTIFIER` of the StatuetteHunt target (Signing & Capabilities, Bundle Identifier). It must match the bundle id of the iOS app in Firebase. |
| The routes' base URL (`https://hackstage--hackstage-2026.europe-west4.hosted.app`, the App Hosting backend) | `Config.routesBaseURL` in `StatuetteHunt/Config.swift` |
| Meta app id (`29193784106957391`) | `Config.metaAppId` in `StatuetteHunt/Config.swift` |
| NFC and camera usage texts, `instagram-stories` and `instagram` (to open the brand's account for a Follow) | `StatuetteHunt/Info.plist` |
| The Video share challenges' videos (the challenge's `video` plus `.mp4`; a test checks both are in the app) | `StatuetteHunt/coca-cola-nibiru.mp4` (Vega): 15 seconds, 1080 x 1920, H.264 at about 4.8 Mbit/s with AAC sound, 9.5 MB. `StatuetteHunt/red-bull-nibiru.mp4` (Orion): 15 seconds, 1080 x 1920, H.264 at about 12 Mbit/s with AAC sound, 23 MB. Instagram's story limits: up to 20 seconds, under 50 MB. A video plays with sound even when the silent switch is on (`BundledVideo` sets the audio session to playback). |
| The Instagram and TikTok glyphs on the share buttons (from `prototypes/ios-screens.html`) | `StatuetteHunt/Assets.xcassets` |
| NFC Tag Reading entitlement | `StatuetteHunt/StatuetteHunt.entitlements` |

## Code

- `AttendeeStore.swift`: the only file that imports Firebase, and the one observable store: it listens to every hint, the attendee's own document and "my statuette" documents and the rewards, fetches the leaderboard (top 20 by points earned, own rank by count), and posts to `POST /api/scan`, `POST /api/verify-share` and `POST /api/complete` with the attendee's Firebase ID token. It never reads statuettes, brands, scans, completions or counters. Previews and tests use `AttendeeStore.sample(onboarded:points:)`: the demo attendee (450 points by default, 2 claimed) ranked 2,150th, or 1,300th from 950 points earned (after the stage's gold completion), their two statuettes `MyStatuette.sampleVega` (silver, its gold Video share next) and `.sampleOrion` (bronze, its silver Quiz next), which a test checks against `contract/samples/scan-offered-gold.json` and `scan-offered-silver.json`, 100 hints and the seeded rewards. Its `verifyShare` and `complete` throw; the previews' answer is `CompletionAnswer.sample`, which a test checks against `contract/samples/verify-share.json`.
- `Contract.swift`: the contract's models (the same shapes as `web/contract/types.ts`) and the decoding of the routes' answers and errors. The test target holds `../contract/samples/` as a folder reference, and a test decodes every file in it.
- `StatuetteHuntApp.swift`: launch (sign in, read the attendee document once, then onboarding, the tabs or "Try again"); with the tabs open it keeps the store listening, and a failed listener also means "Try again".
- `Onboarding.swift`, `Tabs.swift`: onboarding and the tabs. The Scan button opens the system's NFC sheet over whatever tab is open.
- `Scan.swift`: the scan. An `NFCNDEFReaderSession` reads the tag, the statuette id is the text of its first NDEF Text record, and the id goes to `POST /api/scan`. A cancelled or failed read just closes the sheet; a tag that is not a festival statuette gives the alert "This is not a festival statuette".
- `StatuetteScreen.swift`: the statuette screen, opened by a scan. Opened from elsewhere (`start: nil`), Start is replaced by "Scan the statuette to start". Start shows only for a challenge the app can run (`NextChallenge.runnable`: a Video share with its video, a Follow with its account, a Quiz with its questions; otherwise "This challenge is not in the app yet"), and opens the Video share challenge or the Follow or Quiz challenge; Watch video on a completed Video share pushes its video. Its previews show each state from sample data.
- `VideoShare.swift`: the Video share challenge, over the whole screen so the tab bar is hidden: the selfie (the front camera; the picture is dropped at once, never stored or sent), the challenge's bundled video playing at once, "Share to Instagram" (the video's bytes on the pasteboard under `com.instagram.sharedSticker.backgroundVideo`, then `instagram-stories://share?source_application=<Config.metaAppId>`; an alert when Instagram is not installed) and "Share to TikTok" (opens nothing), then "Shared to … ? Press Verify", Verify (`POST /api/verify-share`) and the Gold screen. Leaving halfway records nothing and closes the statuette screen: a new scan is needed. Its previews show the video before and after a share press, Verify running and the Gold screen from the sample answer. `AttendeeStore.record` posts a completion and fetches the leaderboard position before and after, for the Gold screen of every challenge.
- `FollowQuiz.swift`: the Follow and Quiz challenges, over the whole screen. A Follow opens the brand's account (`instagram://user?username=…`, or instagram.com without the app), then asks "Followed …? Press Verify" and posts `POST /api/complete` without answers; a Quiz shows its questions and posts the option picked per question once every one is answered, with "Not quite" on wrong answers. Both end on the Gold screen; leaving halfway records nothing. Its previews show the Follow before and after the Instagram button, and Vega's quiz.
- `MapTab.swift`: the Map tab. The map image is `../assets/festival-map.png`, referenced by the app target (not copied), in a `UIScrollView` that zooms up to 4 times; the hint circles and pins are SwiftUI laid over it. Hints in the same square of the map, 84 points across at the zoom's step, are one number (`hintGroups(_:mapSize:zoom:)`), regrouped only when the zoom crosses a half step (1, 1.41, 2, 2.83, 4), and at 4 every hint is its own circle; pins are never grouped. A circle opens the "Hidden statuette" text, a number doubles the zoom, centred on it, a pin opens the statuette screen with `start: nil`.
- `Collection.swift`: the Collection tab: the milestone progress ("2/5 claimed, +500 points", shared with the Points tab), the claimed statuettes (the astronaut in the tier colour, name with a pink dot when a challenge is available, brand, the tier track with the tier's name), then "98 more are out there". A row opens the statuette screen with `start: nil`.
- `Leaderboard.swift`: the Leaderboard tab: the top 20 and the attendee's own row, added below when outside it. Fetched again on each visit and when the attendee's points earned change.
- `Points.swift`: the Points tab: the balance, the milestone progress and the rewards. An affordable reward has Redeem, which opens a static pass; it takes no points and writes nothing.
