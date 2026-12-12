# NFC tag payload and how iOS reads it

Research date: 2026-12-12. Question: what to write on a statuette's NFC tag, and which iOS reading path to use for a one-iPhone stage demo built in under a day.

Claims are tagged with a source id (`[A1]`, `[H]`, `[N1]`, ...) listed in [Sources](#sources). Anything not found in a primary source is marked **unconfirmed**. Nothing here was tested on a device.

## Short answer

- Write **one NDEF URI record holding an `https` URL** on the tag. The same payload serves both reading paths, so the choice of path does not change what is on the tag.
- Build the **in-app Scan button (`NFCNDEFReaderSession`) first** and use it as the stage path. It needs one capability and one Info.plist key, and no website.
- Add **background tag reading through a universal link** second, if time allows. Show it on stage only if it worked in rehearsal on the demo phone.
- Skip copy protection for the demo.

Payload (fill in the Firebase project id and the statuette id):

```
NDEF message, 1 record
  TNF:  0x01 (NFC Forum well-known type)
  Type: "U"  (URI)
  URI:  https://<firebase-project-id>.web.app/s/<statuette-id>

Example: https://<firebase-project-id>.web.app/s/statue-01
```

## Option 1: NDEF URL + background tag reading + universal link

**What the user does.** With the screen on, holds the top of the iPhone near the tag. iOS shows a notification; the user taps it; the app opens. If the phone is locked, iOS asks for unlock before handing the data to the app [A1]. So it is two actions (hold, tap the banner), not one. The system looks for tags "whenever the screen is illuminated" [A9].

**Devices.** "iPhone XS and later support background tag reading" [A1]. Older iPhones need the in-app path, and Apple tells apps to offer both [A1][A9].

**What iOS accepts on the tag.** The system looks in the tag's NDEF message for a record with `typeNameFormat == .nfcWellKnown` and `type == "U"`. With several URI records it uses the first. The URI must be a universal link or a supported system URL scheme (http/https, mailto, sms, tel, facetime, maps, HomeKit). "Background tag reading doesn't support custom URL schemes. Use universal links instead." [A1]

**Capability and keys.** Associated Domains capability with `applinks:<domain>` [A1][A5]. No NFC capability and no `NFCReaderUsageDescription` are needed for this path alone [A1].

**Delivery to the app.**
- UIKit: `application(_:continue:restorationHandler:)` (or `scene(_:continue:)` / `scene(_:willConnectTo:options:)`) receives an `NSUserActivity` of type `NSUserActivityTypeBrowsingWeb`; the tag data is in `userActivity.ndefMessagePayload` [A1][A7].
- SwiftUI: "SwiftUI passes a Universal Link to your app directly as a URL", received with `onOpenURL(perform:)`, not `onContinueUserActivity` [A8]. `onOpenURL` gives the URL only.
- Whether a SwiftUI app can still get `ndefMessagePayload` (through a `UIApplicationDelegateAdaptor` scene delegate) is **unconfirmed**.

**When background reading does not fire** [A1][A9]:
- the device has never been unlocked since restart;
- a Core NFC reader session is in progress (the in-app scan sheet is up);
- Wallet or Apple Pay is in use;
- the camera is in use;
- Airplane Mode is on.

Apple's list has no entry for "your own app is in the foreground" or "the phone was just unlocked". Whether either blocks a read in practice is **unconfirmed**; test on the demo phone. The doc says the notification appears "each time it reads a new tag" [A1]; how soon the same tag notifies again is **unconfirmed**.

**Universal link requirements** [A5][A6][A10]:
- Serve `https://<domain>/.well-known/apple-app-site-association` (no extension) over HTTPS with a valid certificate and **no redirects**.
- Content, in Apple's current format:
  ```json
  {
    "applinks": {
      "details": [
        { "appIDs": ["<TEAMID>.<bundle.id>"], "components": [{ "/": "/s/*" }] }
      ]
    }
  }
  ```
- Entitlement entry `applinks:<domain>`: no scheme, path, port or trailing slash. Each subdomain needs its own entry and its own file.
- Since iOS 14 the device gets the file from an Apple CDN, not from the site. The device downloads it when the app is installed and re-checks about once a week; "To download a newer version of the AASA file, reinstall the app. There is no direct CDN invalidation option." The CDN fetches a domain's file "within 24 hours".

**Development build from Xcode.** Works. TN3155 names "running your app from Xcode" as a case for the alternate mode: write the entitlement as `applinks:<domain>?mode=developer`, sign with a development profile, and on the phone turn on Settings > Developer > Associated Domains Development. The device then fetches the file straight from the site and skips the CDN [A6][A10]. Remove `?mode=developer` before App Store submission [A6]. Settings > Developer > Universal Links > Diagnostics checks a URL against installed apps [A10].

**Firebase Hosting as the host.** Yes.
- Every project gets `<project-id>.web.app` and `<project-id>.firebaseapp.com` at no cost, and Firebase's own guide puts the file in `public/.well-known/apple-app-site-association` [F1].
- The guide adds a header in `firebase.json` because the file has no extension [F1]:
  ```json
  "headers": [{
    "source": "/.well-known/apple-app-site-association",
    "headers": [{ "key": "Content-Type", "value": "application/json" }]
  }]
  ```
- The Firebase guide's sample file uses the legacy `appID`/`paths` format; Apple says not to mix formats and recommends `appIDs`/`components` [A10].
- **Unconfirmed**, check after deploy: the default `"ignore": ["**/.*"]` in `firebase.json` [F2] may or may not skip the `.well-known` folder (the guide does not mention changing it), and `appAssociation` defaults to `AUTO`, under which Hosting "can dynamically generate ... apple-app-site-association files" for Dynamic Links [F2]; how that interacts with a static file is not documented. `curl -v https://<project-id>.web.app/.well-known/apple-app-site-association` must return 200, the JSON, and no 301/302 [A10].

**App not installed.** "If there are no installed apps associated with the universal link, the system opens the link in Safari" [A1]. Hosting returns 404 for `/s/<id>` unless a page or rewrite exists, so add a rewrite of `/s/**` to a "get the app" page.

**Stage risks.**
- The association is checked at install; if it failed, the tap opens Safari with no error.
- TN3155: long-pressing a link and choosing the browser "will set the default behavior for your device" for that domain, so a phone can be left opening the link in Safari [A10].
- The banner must be tapped, and it is small on a mirrored screen.
- Whether the tap needs a network connection at scan time is **unconfirmed** (association is verified at install [A5]).

### App Clip variant

NFC tags are a supported App Clip invocation [A11]. Default and demo App Clip links require the app and App Clip "to pass App Store review and to be available in the App Store" [A11]. On a development device, a Local Experience (Settings > Developer > Local Experiences) launches a development-signed App Clip from an NFC tag without associated domains [A12]. It needs a second target, shows an App Clip card first, and only works on phones where the local experience is registered. Not worth it inside 24 hours.

## Option 2: in-app Core NFC reader session

**What the user does.** Opens the app, presses Scan, the system scan sheet appears, holds the iPhone near the tag. The app must be in the foreground.

**Devices.** In-app reading "has been supported on iPhones since the iPhone 7" [A13]. Core NFC works only on iPhones [A14]; check `NFCReaderSession.readingAvailable` first [A3].

**Capability and keys** [A2][A4]:
- Capability "Near Field Communication Tag Reading", which adds the entitlement `com.apple.developer.nfc.readersession.formats`. The current doc lists `TAG` as its only possible value; use whatever Xcode writes.
- Info.plist `NFCReaderUsageDescription` (non-empty). "If the app attempts to read a tag without providing this key and string, the app exits."
- Nothing else for NTAG21x. The ISO 7816 select-identifiers and FeliCa keys are for other tag families.

**Two session classes.**

| | `NFCNDEFReaderSession` | `NFCTagReaderSession` |
|---|---|---|
| iOS | 11+ [A3] | 13+ [A3] |
| Returns | NDEF messages (`didDetectNDEFs`), or `NFCNDEFTag` objects for writing (`didDetect tags`) | Tag objects: NTAG21x arrives as `NFCMiFareTag` |
| Tag UID | Not exposed | `NFCMiFareTag.identifier` [A3] |
| NDEF read/write | Yes | Yes: `NFCMiFareTag` conforms to `NFCNDEFTag` [SDK] |
| Polling | automatic | `.iso14443` for NTAG21x [SDK] |

`init(pollingOption:delegate:queue:)` is deprecated from iOS 26.4 in favour of `init(configuration:delegate:queue:)` [A3][SDK]; it still compiles. That NTAG21x reports `mifareFamily == .ultralight` is **unconfirmed**.

**Session rules** [SDK][A2][A3]:
- A modal system sheet appears on `begin()` and cannot be replaced; `alertMessage` sets its text.
- 60-second limit per session, then `readerSessionInvalidationErrorSessionTimeout`.
- One session system-wide; a second one queues or fails with `SystemIsBusy`.
- The session ends with `SessionTerminatedUnexpectedly` when the app goes to the background.
- An invalidated session cannot be reused: create a new one per Scan press.
- `invalidateAfterFirstRead: true` closes the sheet after the first read.
- A missing entitlement gives `readerErrorUnsupportedFeature` (NDEF session) or `readerErrorSecurityViolation` (tag session).

**App not installed.** Nothing happens through this path. With a URL on the tag, iOS background reading still opens Safari (Option 1).

**Stage risks.** Fewer moving parts: no website, no association, no banner to tap. The remaining ones are the 60-second timeout (press Scan when ready, not before talking), and antenna position (top edge of the iPhone; Apple's wording is "hold near", not "tap" [A9]).

## Tag types

- NTAG213/215/216 are NFC Forum Type 2 Tags, ISO/IEC 14443 Type A, with a factory-programmed, write-protected 7-byte UID [N1].
- NDEF capacity at delivery: 144 / 496 / 872 bytes (user memory 144 / 504 / 888) [N1]. The payload above is under 60 bytes, so all three fit.
- Core NFC reads NDEF on "NFC Forum Tag type 1 to 5" [SDK][A3], which covers Type 2. Apple does not name NTAG models.
- Background reading needs the tag to be NDEF-formatted with a URI record [A1]. A blank tag does nothing until written.

## Writing the tags

- **NFC Tools (wakdev), iOS, free**: Write > add a record > URL. Lists NTAG213/215/216 as tested and shows the tag type and serial number on read. Version 3.6, needs iOS 17+ [T1]. Third-party; fastest route.
- **Own code**: `NFCNDEFReaderSession` with `invalidateAfterFirstRead: false`, implement `readerSession(_:didDetect:)`, then `connect` > `queryNDEFStatus` (must be `.readWrite`) > `writeNDEF` [A2]. Build the record with `NFCNDEFPayload.wellKnownTypeURIPayload(url:)` [A3]. Only worth it if tags must be written in bulk.
- **Locking**: `writeLock` (and the lock function in NFC Tools) is permanent [SDK]. Do not lock the demo tag before the demo.
- NXP TagWriter is listed by NXP as an Android application [N3]; an iOS version is **unconfirmed**.

## Stopping a copied URL from counting

| Method | What it needs | Stops |
|---|---|---|
| Count only NFC-originated opens | In-app session result, or `ndefMessagePayload` non-empty (Apple: for activities not from background reading the record has `typeNameFormat == .empty` [A1][A7]) | A URL pasted or shared. Client-side only. |
| Tag UID check | `NFCTagReaderSession` and a UID stored per statuette | Same as above plus a rewritten tag. Background reading does not deliver the UID [A7]. The UID is static and readable by any phone, so it is an identifier, not a secret. |
| NTAG21x UID / NFC counter ASCII mirror | Tag configuration; the chip inserts UID and a 24-bit read counter into the NDEF text [N1] | Nothing cryptographic; values can be copied. |
| NTAG 424 DNA SUN | Different tags, AES-128 keys provisioned per tag, a server check | Replay: each tap yields a URL with encrypted UID + counter and a CMAC (`?picc_data=...&cmac=...`), and the read counter exists "to allow replay detection" [N2][N3]. |

NTAG 424 DNA on iOS: the data sheet (2019) says SUN is "guaranteed to work on Android (without a dedicated app) and iOS11 (with an app)" [N2]; the 2025 application note says NFC devices "open the link without any dedicated application" [N3]. That it works with iOS background tag reading is **unconfirmed**.

Worth it for the demo: no. One phone scans one statuette that the team controls. If a rule is wanted later, the cheapest is one scan per user per statuette, enforced in the backend.

## Recommendation for the stage demo

1. Write the URL payload above on the tag with NFC Tools. Read it back with the same app.
2. Add the NFC Tag Reading capability and `NFCReaderUsageDescription`. Scan button > `NFCNDEFReaderSession(delegate:queue:invalidateAfterFirstRead: true)` > take `records.first?.wellKnownTypeURIPayload()` > last path component is the statuette id > load the challenge. This is the stage path.
3. If time allows: deploy the association file to Firebase Hosting, add `applinks:<firebase-project-id>.web.app?mode=developer`, turn on Associated Domains Development on the phone, reinstall, and route `onOpenURL` into the same "show statuette" function as step 2.
4. On stage: phone unlocked, Airplane Mode off, camera closed. Use the background tap only if it worked in rehearsal on that phone; otherwise press Scan.

Both paths end in the same function with the same statuette id, so step 3 adds no second code path for the challenge screen.

## Unconfirmed items in one list

- Background reading while the app itself is in the foreground, or straight after unlock: not in Apple's exclusion list, not tested.
- Re-notification delay for the same tag.
- Network needed at tap time for the universal link to resolve to the app.
- `ndefMessagePayload` reachable from a SwiftUI-lifecycle app.
- Firebase Hosting: default `ignore` glob versus `.well-known`, and `appAssociation: AUTO` versus a static file.
- `mifareFamily` value reported for NTAG21x.
- NTAG 424 DNA SUN through iOS background reading.
- NXP TagWriter on iOS.

## Sources

Apple pages carry no publication date; all were read on 2026-12-12 from developer.apple.com.

- **[A1]** Apple, "Adding Support for Background Tag Reading". https://developer.apple.com/documentation/corenfc/adding-support-for-background-tag-reading
- **[A2]** Apple, "Building an NFC Tag-Reader App" (sample, iOS 13+). https://developer.apple.com/documentation/corenfc/building-an-nfc-tag-reader-app
- **[A3]** Apple, Core NFC reference: framework overview, `NFCNDEFReaderSession`, `NFCTagReaderSession`, `NFCMiFareTag`, `NFCReaderError.Code`, `NFCNDEFPayload.wellKnownTypeURIPayload`. https://developer.apple.com/documentation/corenfc
- **[A4]** Apple, "Near Field Communication Tag Reader Session Formats Entitlement" and `NFCReaderUsageDescription`. https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.nfc.readersession.formats , https://developer.apple.com/documentation/bundleresources/information-property-list/nfcreaderusagedescription
- **[A5]** Apple, "Supporting associated domains". https://developer.apple.com/documentation/xcode/supporting-associated-domains
- **[A6]** Apple, "Configuring an associated domain" and "Associated Domains Entitlement". https://developer.apple.com/documentation/xcode/configuring-an-associated-domain , https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.associated-domains
- **[A7]** Apple, `NSUserActivity.ndefMessagePayload` (iOS 12+). https://developer.apple.com/documentation/foundation/nsuseractivity/ndefmessagepayload
- **[A8]** Apple, SwiftUI `onOpenURL(perform:)` and `onContinueUserActivity(_:perform:)`. https://developer.apple.com/documentation/swiftui/view/onopenurl(perform:)
- **[A9]** Apple, Human Interface Guidelines, "NFC". https://developer.apple.com/design/human-interface-guidelines/nfc
- **[A10]** Apple, "TN3155: Debugging universal links", last revised 2025-05-15. https://developer.apple.com/documentation/technotes/tn3155-debugging-universal-links ; also "Allowing apps and websites to link to your content", https://developer.apple.com/documentation/xcode/allowing-apps-and-websites-to-link-to-your-content
- **[A11]** Apple, "Configuring App Clip experiences". https://developer.apple.com/documentation/appclip/configuring-the-launch-experience-of-your-app-clip
- **[A12]** Apple, "Testing the launch experience of your App Clip". https://developer.apple.com/documentation/appclip/testing-the-launch-experience-of-your-app-clip
- **[A13]** Apple, WWDC20 session 10209 "What's new in Core NFC", transcript. https://developer.apple.com/videos/play/wwdc2020/10209/
- **[A14]** Apple Developer Forums thread 808604, reply by an Apple engineer, November 2025. https://developer.apple.com/forums/thread/808604
- **[SDK]** Core NFC header comments in the iPhoneOS 27.2 SDK shipped with Xcode 27.2 (build 27B52): `NFCNDEFReaderSession.h`, `NFCTagReaderSession.h`, `NFCMiFareTag.h`, `NFCNDEFTag.h`, `NFCError.h`.
- **[N1]** NXP, "NTAG213/215/216" product data sheet, Rev. 3.2, 2 June 2015. https://www.nxp.com/docs/en/data-sheet/NTAG213_215_216.pdf
- **[N2]** NXP, "NTAG 424 DNA" (NT4H2421Gx) product data sheet, Rev. 3.0, 31 January 2019. https://www.nxp.com/docs/en/data-sheet/NT4H2421Gx.pdf
- **[N3]** NXP, AN12196 "NTAG 424 DNA and NTAG 424 DNA TagTamper features and hints", Rev. 2.0, 4 March 2025. https://www.nxp.com/docs/en/application-note/AN12196.pdf
- **[F1]** Firebase, "Migrate from Dynamic Links to App Links & Universal Links", last updated 2026-12-09. https://firebase.google.com/support/guides/app-links-universal-links
- **[F2]** Firebase, "Configure Hosting behavior", last updated 2026-12-09. https://firebase.google.com/docs/hosting/full-config
- **[T1]** App Store listing, "NFC Tools" by wakdev, version 3.6, read 2026-12-12 (third-party, not a primary source for iOS behaviour). https://apps.apple.com/us/app/nfc-tools/id1252962749
