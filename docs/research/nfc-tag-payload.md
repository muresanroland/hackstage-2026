# NFC tag payload and how iOS reads it

Research date: 2026-12-12.

**Scope, decided by the user on 2026-12-12:** scanning happens only inside the app, through an in-app Core NFC reader session. iOS must not trigger anything on its own when a phone touches a statuette. The tag carries a statuette id; the app reads it and fetches the challenge. Two payloads are compared:

- **(a)** a plain id: an NDEF Text record, a custom (external-type) record, or no payload at all and the tag UID as the id;
- **(b)** a link that contains the id, which the in-app scan parses.

Claims carry a source id (`[A1]`, `[SDK]`, `[N1]`, ...) listed in [Sources](#sources). Anything not found in a primary source is marked **unconfirmed**. Nothing here was tested on a device.

## Short answer

- Use **(a): one NDEF Text record holding the statuette id**, read with `NFCNDEFReaderSession` from a Scan button.
- An `https` link (b) is the one payload iOS acts on by itself: every iPhone XS or later shows a notification when it touches the tag outside the app. That breaks the scope decision.
- Write the tag with NFC Tools. Do not lock it before the demo.
- Skip copy protection for the demo.

Record to write (example id `statuette-01`):

```
NDEF message, 1 record
  TNF:      0x01 (NFC Forum well-known type)
  Type:     "T" (Text)
  Encoding: UTF-8, language "en"
  Text:     statuette-01

NDEF message bytes (19):
  D1 01 0F 54 02 65 6E 73 74 61 74 75 65 74 74 65 2D 30 31
```

## 1. What iOS does outside the app, per payload

Background tag reading runs on iPhone XS and later whenever the screen is on [A1][A9]. Apple documents exactly one thing it looks for: "the system inspects the tag's NDEF message for a URI record" with `typeNameFormat == .nfcWellKnown` and `type == "U"`; "the URI record must contain either a universal link or a supported URL scheme" [A1].

| On the tag | Outside the app (iPhone XS+, screen on) | Silent? |
|---|---|---|
| URI record, `https` link, an installed app claims the domain | Notification; tapping it opens the app [A1] | No |
| URI record, `https` link, no app claims the domain | Notification; "the system opens the link in Safari" [A1] | No |
| URI record, other system scheme (`tel:`, `mailto:`, `sms:`, maps, ...) | Notification; tapping opens that system app [A1] | No |
| URI record, custom scheme (`myapp://...`) | "Background tag reading doesn't support custom URL schemes" [A1]. The doc does not say whether anything is shown | Expected yes, **unconfirmed** |
| Text record (`T`) | Not a URI record, so outside what the system processes [A1] | Yes by the documented behaviour; **unconfirmed** on device |
| External-type or MIME record | Same as Text | Same |
| Empty NDEF message (NTAG21x as delivered [N1]) | No record to match | Same |
| Nothing used but the UID | Same as empty | Same |

Notes:

- Apple's page states what is processed and never says "other records are ignored" in so many words. The "silent" rows are the reading of that page, not a quoted guarantee. Check takes ten seconds: write the tag, lock the phone screen on, touch the tag, expect nothing.
- A message that mixes records is not silent: "If the NDEF message contains more than one URI record, the system uses the first one" [A1]. One URI record anywhere in the message is enough.
- iPhone 7 through X have no background reading at all [A1][A13].
- One trigger exists that no payload prevents: the Shortcuts "NFC Tag" personal automation. It keys on the tag's unique identifier and ignores the tag's data [A15]. It only runs on a phone whose owner set it up for that very tag.

## 2. Payload (b): a link with the id

**Outside the app.** With an `https` link the phone shows a notification on every touch (table above). What the tap opens:

- the app, if it is installed and its Associated Domains entitlement matches a hosted `apple-app-site-association` file [A1][A5];
- Safari, in every other case, including "app not installed" [A1];
- the App Store only if the link itself is an App Store or App Clip link; iOS does not send an unclaimed link to the App Store [A1][A11].

So (b) with `https` either opens the app from outside (ruled out by the scope decision) or opens a web page. It cannot be made silent.

**Does an active in-app session win over background reading?** Documented yes. "A Core NFC reader session is in progress" is on Apple's list of times when background tag reading is unavailable [A1], and the HIG repeats it: "background reading isn't available when an NFC scanning sheet is visible" [A9]. The in-app session reads the URI record as data and nothing opens.

Two gaps that the documentation does not close:

- How reliable that priority is in practice is **unconfirmed** (not tested).
- The priority lasts only while the session does. With `invalidateAfterFirstRead: true` the session ends on the first read, often with the phone still on the tag. Nothing in the docs stops background reading from then reading the same tag and posting its notification over the challenge screen. **Unconfirmed**, and it can only happen with a URI payload.

**(b) with a custom scheme** (`myapp://statuette/statuette-01`) avoids the notification as far as documented, but then it is no longer a link iOS will follow, so it is a plain id with extra parsing.

## 3. `NFCNDEFReaderSession` vs `NFCTagReaderSession`

Common to both [A2][A3][A4][SDK]:

- Capability "Near Field Communication Tag Reading", which adds the entitlement `com.apple.developer.nfc.readersession.formats`. The current doc lists `TAG` as its only possible value; keep what Xcode writes.
- Info.plist `NFCReaderUsageDescription`, non-empty. Without it "the app exits" on the first scan.
- No Associated Domains, no website, no other Info.plist keys for NTAG21x.
- iPhone only [A14], iPhone 7 and later [A13]. Check `NFCReaderSession.readingAvailable` before starting.
- A modal system scan sheet appears on `begin()`. It cannot be replaced or restyled; `alertMessage` sets its text and can be updated while the session is valid; `invalidate(errorMessage:)` shows an error on the sheet before closing it.
- One reader session system-wide. A second one is queued or fails with `readerSessionInvalidationErrorSystemIsBusy`.
- An invalidated session cannot be reused: create a new one per Scan press.
- With `queue: nil` the callbacks arrive on an internal serial queue, not the main thread.

| | `NFCNDEFReaderSession` | `NFCTagReaderSession` |
|---|---|---|
| Since | iOS 11 | iOS 13 |
| What the delegate gets | `didDetectNDEFs`: the NDEF messages, already read | `didDetect tags`: tag objects; NTAG21x arrives as `NFCMiFareTag` |
| Steps to the id | none: read `records` | `connect(to:)`, then `readNDEF` (`NFCMiFareTag` conforms to `NFCNDEFTag`) |
| Tag UID | not exposed | `NFCMiFareTag.identifier`, big-endian |
| Tags it reports | only tags with a valid NDEF message (NFC Forum types 1 to 5) | any ISO 14443 tag when polling `.iso14443`, NDEF or not |
| `invalidateAfterFirstRead` | yes: `true` closes the sheet after the first tag and reports `readerSessionInvalidationErrorFirstNDEFTagRead`, which is success, not a failure | no such flag: call `invalidate()` yourself |
| Time limit | 60 seconds after `begin()`, then `readerSessionInvalidationErrorSessionTimeout` [SDK] | not stated in the header; Apple's WWDC20 session says Core NFC sessions last "up to 60 seconds" [A13] |
| App goes to background | `readerSessionInvalidationErrorSessionTerminatedUnexpectedly` [SDK] | not stated; assume the same |
| Missing entitlement | `readerErrorUnsupportedFeature` | `readerErrorSecurityViolation` |
| Initialiser | `init(delegate:queue:invalidateAfterFirstRead:)` | `init(pollingOption:delegate:queue:)` is deprecated from iOS 26.4 in favour of `init(configuration:delegate:queue:)` |

Stage reliability, from the documented rules:

- Press Scan when ready to scan. The 60-second clock starts at `begin()`.
- Treat `FirstNDEFTagRead` and `UserCanceled` as normal endings; show an alert only for the rest [A2].
- A tag that was never written holds an empty NDEF message [N1]. The NDEF session has an error code for it (`ndefReaderSessionErrorZeroLengthMessage` [A3]); how the session surfaces it with `didDetectNDEFs` is **unconfirmed**. Scan the written tag in rehearsal.
- The antenna is at the top edge of the iPhone; Apple's wording for users is "hold near", not "tap" [A9].
- `NFCNDEFReaderSession` has fewer steps that can fail: no connect, no second round trip. Use `NFCTagReaderSession` only if the UID is needed.

## 4. Writing and locking the tags

**NFC Tools (wakdev), iOS, free.** Writes "a simple text" (a Text record), "a link to a website", or "personalised data"; lists NTAG213/215/216 as tested; on read shows the tag type and serial number; has per-tag actions "password, NFC counter, lock, format, erase and memory". Version 3.6, needs iOS 17 or later [T1]. Third-party, and the fastest route. Read the tag back in the same app after writing.

**Own code.** `NFCNDEFReaderSession` with `invalidateAfterFirstRead: false`, implement `readerSession(_:didDetect:)` (its presence turns the session into read-write and suppresses `didDetectNDEFs`), then `connect` > `queryNDEFStatus` (must be `.readWrite`) > `writeNDEF` [A2][SDK]. Build the record with `NFCNDEFPayload.wellKnownTypeTextPayload(string:locale:)`; read it with `wellKnownTypeTextPayload()`, which returns `(String?, Locale?)` [A3]. Worth it only for writing many tags.

**Locking.**

- `NFCNDEFTag.writeLock`: "This is a permanent operation" [SDK]. On NTAG21x the lock bits are irreversible: "If a bit is set to logic 1, it cannot be changed back to logic 0" [N1].
- NTAG21x also has a reversible option, a 32-bit password "to prevent unauthorized memory operations" [N1]; NFC Tools exposes it [T1].
- As delivered, the lock bytes are `00 00` and the user memory is freely writable [N1], so anyone with a writer app can change an unlocked tag.
- Demo: do not lock. A wrong id on stage must be fixable, and a locked tag cannot take a different record later.
- Festival: lock or password-protect each tag after reading it back, and keep spare tags.

## Tag types

- NTAG213/215/216 are NFC Forum Type 2 Tags, ISO/IEC 14443 Type A, with a factory-programmed, write-protected 7-byte UID [N1].
- NDEF capacity at delivery: 144 / 496 / 872 bytes [N1]. The record above is 19 bytes.
- They ship NDEF-formatted with an empty message (`03 00 FE`) [N1], so no formatting step is needed.
- Core NFC reads NDEF on "NFC Forum Tag type 1 to 5" [SDK]. Apple does not name NTAG models. That NTAG21x reports `mifareFamily == .ultralight` is **unconfirmed**.

## Copy protection, briefly

With in-app scanning only, a shared link cannot count as a scan. What remains is a second tag carrying the same text.

| Method | Needs | Stops |
|---|---|---|
| UID check | `NFCTagReaderSession`, and the UID stored per statuette | A copy of the text on another tag. The UID is static and readable by any phone: an identifier, not a secret. |
| NTAG21x UID / counter ASCII mirror | Tag configuration [N1] | Nothing cryptographic. |
| NTAG 424 DNA SUN | Different tags, AES-128 keys per tag, a server check; each read yields encrypted UID + counter and a CMAC, and the counter is there "to allow replay detection" [N2][N3] | Copies and replays. |

Worth it for the demo: no. One phone scans one statuette the team controls. The cheap rule for later is one scan per user per statuette, enforced in the backend, plus the UID check if cloned tags become a problem.

## Recommendation: (a), a Text record

Why (a) over (b):

- It is the payload that does nothing outside the app, as far as Apple documents. An `https` link shows a notification on every touch and can show one right after the in-app scan closes.
- It needs no domain, no hosted file and no Associated Domains entitlement.
- The app code is shorter: take the text, look up the challenge.

Why a Text record over the other forms of (a):

- **Over the UID alone.** The UID needs `NFCTagReaderSession`, a connect step, and a registration step that maps each UID to a statuette; replacing a damaged tag means a database change. It writes nothing and cannot be altered, which makes it a good later hardening (store the UID next to the id and check both), not a first build.
- **Over an external-type record.** Same behaviour on iOS, but it has to be written with own code or NFC Tools' "personalised data" and is not readable at a glance in a tag app.

What to write:

```
NDEF message, 1 record
  header   D1      MB=1, ME=1, SR=1, TNF=0x01 (well-known)
  type len 01
  payload  0F      15 bytes
  type     54      "T"
  payload  02      status: UTF-8, language code length 2
           65 6E   "en"
           73 74 61 74 75 65 74 74 65 2D 30 31   "statuette-01"

D1 01 0F 54 02 65 6E 73 74 61 74 75 65 74 74 65 2D 30 31
```

- In NFC Tools: Write > Add a record > Text > `statuette-01` > Write.
- On the tag the writer wraps the message in an NDEF TLV (`03 10 ... FE`) after any bytes the tag already carries there (NTAG213 ships with a lock-control TLV first [N1]). The tool does this.
- For another id only the text and the two length bytes change: payload length = 3 + id length.
- Keep the id to lowercase ASCII letters, digits and hyphens, equal to the key the challenge is stored under, and treat it as untrusted input: an unknown id shows "not a statuette", nothing else.
- The byte layout follows the NFC Forum NDEF and Text Record Type specifications, which were not re-read for this note [NF]. Confirm by reading the tag back: the record must show as Text, `en`, `statuette-01`.

Reading it:

```swift
// Scan button
session = NFCNDEFReaderSession(delegate: self, queue: nil, invalidateAfterFirstRead: true)
session?.alertMessage = "Hold your iPhone near the statuette."
session?.begin()

// didDetectNDEFs (not on the main thread)
let id = messages.first?.records.lazy.compactMap { $0.wellKnownTypeTextPayload().0 }.first
```

## Unconfirmed items in one list

- Text, external-type and empty tags produce no notification outside the app: documented by omission, not tested.
- A custom-scheme URI record shows nothing outside the app.
- The in-app session's priority over background reading in practice, and whether a URI tag triggers a notification right after the session closes.
- How `NFCNDEFReaderSession` reports a tag with an empty NDEF message.
- The 60-second limit and background termination for `NFCTagReaderSession` (stated only for the NDEF session in the header).
- `mifareFamily` value reported for NTAG21x.
- The record byte layout against the NFC Forum specifications.

## Sources

Apple pages carry no publication date; all were read on 2026-12-12 from developer.apple.com unless noted.

- **[A1]** Apple, "Adding Support for Background Tag Reading". https://developer.apple.com/documentation/corenfc/adding-support-for-background-tag-reading
- **[A2]** Apple, "Building an NFC Tag-Reader App" (sample, iOS 13+). https://developer.apple.com/documentation/corenfc/building-an-nfc-tag-reader-app
- **[A3]** Apple, Core NFC reference: framework overview, `NFCNDEFReaderSession`, `NFCTagReaderSession`, `NFCMiFareTag`, `NFCReaderError.Code`, `NFCNDEFPayload.wellKnownTypeTextPayload`. https://developer.apple.com/documentation/corenfc
- **[A4]** Apple, "Near Field Communication Tag Reader Session Formats Entitlement" and `NFCReaderUsageDescription`. https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.nfc.readersession.formats , https://developer.apple.com/documentation/bundleresources/information-property-list/nfcreaderusagedescription
- **[A5]** Apple, "Supporting associated domains". https://developer.apple.com/documentation/xcode/supporting-associated-domains
- **[A9]** Apple, Human Interface Guidelines, "NFC". https://developer.apple.com/design/human-interface-guidelines/nfc
- **[A11]** Apple, "Configuring App Clip experiences". https://developer.apple.com/documentation/appclip/configuring-the-launch-experience-of-your-app-clip
- **[A13]** Apple, WWDC20 session 10209 "What's new in Core NFC", transcript. https://developer.apple.com/videos/play/wwdc2020/10209/
- **[A14]** Apple Developer Forums thread 808604, reply by an Apple engineer, November 2025. https://developer.apple.com/forums/thread/808604
- **[A15]** Apple, Shortcuts User Guide, "Setting triggers in Shortcuts on iPhone or iPad" (read through a search summary, not the page itself). https://support.apple.com/en-ca/guide/shortcuts/apde31e9638b/ios
- **[SDK]** Core NFC header comments in the iPhoneOS 27.2 SDK shipped with Xcode 27.2 (build 27B52): `NFCNDEFReaderSession.h`, `NFCTagReaderSession.h`, `NFCReaderSession.h`, `NFCMiFareTag.h`, `NFCNDEFTag.h`, `NFCNDEFPayload.h`, `NFCError.h`.
- **[N1]** NXP, "NTAG213/215/216" product data sheet, Rev. 3.2, 2 June 2015. https://www.nxp.com/docs/en/data-sheet/NTAG213_215_216.pdf
- **[N2]** NXP, "NTAG 424 DNA" (NT4H2421Gx) product data sheet, Rev. 3.0, 31 January 2019. https://www.nxp.com/docs/en/data-sheet/NT4H2421Gx.pdf
- **[N3]** NXP, AN12196 "NTAG 424 DNA and NTAG 424 DNA TagTamper features and hints", Rev. 2.0, 4 March 2025. https://www.nxp.com/docs/en/application-note/AN12196.pdf
- **[NF]** NFC Forum, "NFC Data Exchange Format (NDEF)" and "Text Record Type Definition" technical specifications. Named as the owners of the record layout; not read for this note.
- **[T1]** App Store listing, "NFC Tools" by wakdev, version 3.6, read 2026-12-12 (third-party, not a primary source for iOS behaviour). https://apps.apple.com/us/app/nfc-tools/id1252962749

An earlier pass of this note (commit `e74490d` on this branch) compared the universal-link path in detail, including `apple-app-site-association` hosting on Firebase Hosting and development builds. It was dropped from this version by the scope decision above.
