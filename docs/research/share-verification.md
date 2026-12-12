# What an iOS app can verify about a video share

Research ticket: "What can an iOS app verify about a video share to Instagram, TikTok or the system share sheet?"

All sources were read on 2026-12-12. Each claim carries a source tag such as [A1]; the list is at the end. "Unconfirmed" means no primary source read today states it.

## Short answer

- No iOS share path to Instagram returns a confirmation that something was published. The share sheet, the Stories scheme and the Reels scheme all hand the video to Instagram and report nothing back.
- The share sheet's `completed` flag means "the chosen service says it finished", as reported by that service. It is not proof of a post, and developers have reported it as `true` after a cancel inside Instagram and WhatsApp.
- SwiftUI `ShareLink` exposes no completion at all.
- TikTok Share Kit is the only client-side path whose callback distinguishes posted, saved as draft, cancelled and failed. It needs a TikTok developer app; production use needs a review that takes "several days to two weeks".
- A real server-side check is possible in one day for one case only: an Instagram professional account that we own and have linked to our own Meta app. Its media list can be read without App Review.
- Checking arbitrary attendees' posts (hashtag search, any-user login) needs Meta App Review plus business verification, or TikTok app review. Not possible in a day.

## 1. System share sheet

### `UIActivityViewController.completionWithItemsHandler` (iOS 8.0+)

What Apple documents [A1][A2]:

- The handler runs "when the user-selected service finishes operating on the data, or when the user dismisses the view controller".
- `activityType`: "the type of the service that was selected by the user". For a third-party share extension this is an identifier chosen by that app, not a constant Apple lists.
- `completed`: "`true` if the service was performed or `false` if it was not", and also `false` "when the user dismisses the view controller without selecting a service".
- `returnedItems`: items modified by an extension, otherwise `nil`. `activityError`: set if the activity failed.

Where the flag comes from: a built-in or custom `UIActivity` reports its own result by calling `activityDidFinish(_:)` with a Boolean [A3]. A share extension ends its request with `completeRequest(returningItems:completionHandler:)` or `cancelRequest(withError:)` [A4]. So `completed` is the target's own statement at the moment the sheet closes. Apple's pages do not spell out that `completeRequest` maps to `completed == true`; that mapping is the accepted reading but is unconfirmed in the text.

The handler fires once, when the sheet goes away. Anything the user does afterwards inside the target app (edit, post, discard) is invisible to our app.

### Per target

| Target | `activityType` | What `completed == true` proves | What it does not prove |
| --- | --- | --- | --- |
| Save Video | `UIActivity.ActivityType.saveToCameraRoll` [A5] | The system save-to-library activity ran | Any share at all |
| Messages | `UIActivity.ActivityType.message` [A5] | The Messages compose activity finished. A 2017 forum report lists Messages among targets where the flag behaved correctly on cancel [A6] | Delivery, recipient, or a public post |
| Instagram | Third-party extension identifier. The exact string is unconfirmed (not in Apple or Meta docs); log it on the demo phone | That Instagram's extension ended its request | A published story, reel or post. A 2019 forum reply reports Instagram returning `true` "even if cancelled" [A6] |
| TikTok | Third-party extension identifier, exact string unconfirmed | That TikTok's extension ended its request | A published video. No primary source read today describes TikTok's behaviour |

Known cases:

- `completed == true` without a post: Apple Developer Forums thread 77776 reports Reminders, Outlook and WhatsApp (2017) and Instagram and WhatsApp (2019) returning `true` after the user cancelled. No Apple staff reply, no iOS version given [A6]. This is developer testimony, not Apple documentation.
- `completed == false` with a post: no primary source found. It follows from the mechanism (the handler has already fired before the user acts in the target app), but a concrete case is unconfirmed.
- "Save Video" then posting by hand from the Photos library looks to our app like a save, not a share.

### SwiftUI `ShareLink` (iOS 16.0+)

`ShareLink` has initialisers taking `item` or `items`, `subject`, `message`, `preview` and a label. None takes a completion handler, and the type exposes no callback [A7][A8]. To observe completion from SwiftUI, present `UIActivityViewController` through a `UIViewControllerRepresentable` and set `completionWithItemsHandler`.

## 2. Instagram

### Sharing to Stories [M1]

- URL scheme: `instagram-stories://share?source_application=<Facebook App ID>`. Add `instagram-stories` to `LSApplicationQueriesSchemes`.
- "Beginning in January 2023, you must provide a Facebook AppID to share content to Instagram Stories." Without it the user sees "The app you shared from doesn't currently support sharing to Stories".
- Content goes on the general pasteboard. Keys shown in the page's samples: `com.instagram.sharedSticker.backgroundImage`, `.stickerImage`, `.backgroundTopColor`, `.backgroundBottomColor`. The data table lists a "Background video asset" (H.264, H.265 or WebM, 1080p, up to 20 seconds, under 50 MB recommended), but the page shows no sample or key name for it. The Reels page uses `com.instagram.sharedSticker.backgroundVideo` [M2]; that the same key works for Stories is unconfirmed by the Stories page.
- Instagram loads the content "in the story composer so the User can publish it". The user can still discard it.
- Callback: none documented. The samples call `openURL` with a `nil` completion handler.
- The page does not say whether the Meta app must be Live. Unconfirmed.

### Sharing to Reels [M2]

- URL scheme: `instagram-reels://share`. Add `instagram-reels` to `LSApplicationQueriesSchemes`.
- Pasteboard keys: `com.instagram.sharedSticker.backgroundVideo` (video data), `com.instagram.sharedSticker.appID` (Meta App ID), optional `com.instagram.sharedSticker.stickerImage`.
- Video: 3 to 60 seconds, 1080p, H.264, H.265 or WebM, under 50 MB recommended.
- Requirement: "You must Go Live with your Meta app before your app users can share content". Whether a Development-mode app works for people with a role on it is unconfirmed.
- Instagram "loads it in the Reels composer, and the user can edit and publish". Callback: none documented.

### Sharing to Feed [M3]

- iOS paths documented: Document Interaction with a `.ig` or `.igo` file (PNG or JPEG only) and the universal link `https://www.instagram.com/create/story`. No documented iOS path hands a video to the feed composer. Callback: none.

### What `UIApplication.open` tells us

The completion Boolean of `open(_:options:completionHandler:)` reports whether the URL was opened; if no app handles the scheme it is `false` [A9]. It says nothing about what happened inside Instagram.

### Registration cost

- A Meta developer account and a Meta app give an App ID in minutes. That is enough for the Stories scheme as documented [M1].
- Going Live: Meta says to switch to Live "after you have completed app development and have completed App Review" [M4]; the App Review page lists app icon, privacy policy URL, category and business email as required settings [M5]. Whether an app that requests no permissions can go Live the same day without business verification is unconfirmed.

## 3. TikTok

### Share Kit for iOS (TikTok OpenSDK) [T1][T2][T3]

- SDK: `https://github.com/tiktok/tiktok-opensdk-ios`, Swift Package or CocoaPods (`TikTokOpenSDKCore`, `TikTokOpenShareSDK`). Latest tag v2.5.0; `main` last pushed 2024-09-04; `Package.swift` sets iOS 12 [T3]. The quickstart says iOS 11 and Xcode 9 [T2].
- Info.plist: `LSApplicationQueriesSchemes` with `tiktokopensdk`, `tiktoksharesdk`, `snssdk1180`, `snssdk1233`; the client key in `CFBundleURLSchemes` [T2].
- Request: `TikTokShareRequest(localIdentifiers:mediaType:redirectURI:)`. The video must be in the photo library ("Your app must have access to the user's photo library"), and `redirectURI` is a "Universal link that's used to callback to your application" [T1]. A universal link needs an associated domain we host.
- Response: `TikTokShareResponse` with `errorCode` and `shareState` [T1][T3]:
  - `0` / `20000`: "Shared success."
  - `-2` / `20013`: user cancelled in TikTok.
  - `20015`: "User saved the shared content as a draft".
  - `20016`: "Posting failed"; `-3`: "User publish content failed."
  - `20004`: not logged in; `20007`, `20011`, `20012`: video length, resolution or format rejected.
- "After a successful sharing session, a dialog will prompt the user to either go back to their app or stay in TikTok." [T1] If the user stays in TikTok, when (or whether) our app receives the response is unconfirmed.
- Limits of the callback:
  - It is client-side. The SDK builds the response from the query parameters of the callback URL, checks only that the URL starts with `redirectURI`, and defaults to `.success` / `.noError` when the parameters are missing [T3]. A server cannot trust it.
  - The docs do not define at which moment "success" is sent (upload started or post public). Unconfirmed.
  - It says nothing about post visibility or later deletion.

### Registration, review, lead time

- "Create a new app, add the required details, and submit it for review. Upon approval, you will be provided with a client key and client secret" [T2].
- "App review may take several days to two weeks after submission." and "you will not have access to the APIs until your application has been approved." [T4]
- Review needs a "fully developed" public website with visible privacy policy and terms, an explanation per product and scope, and at least one end-to-end demo video. "Apps that are still in development or testing will not be approved." [T5]
- Sandbox: "a restricted environment that allows you to try out integrations" without review; up to 5 sandboxes and 10 target accounts, each a TikTok account we own and log in with; a new target user can take up to an hour to appear. "Sandbox mode does not offer access to Content Posting API for public videos or Data Portability API." [T6] The Share Kit guide lists "Test integration with Sandbox" as a step [T7]. No page read today states how a Share Kit post made with sandbox credentials behaves (visibility, response codes). Unconfirmed.

## 4. Server-side checks

### Instagram hashtag search: not feasible in a day

- Needs the "Instagram Public Content Access" feature, which "requires successful completion of the App Review process before your app can access live data" and "is only available with business verification" [M6][M7].
- Limits: 30 unique hashtags per 7 days; recent media only from the last 24 hours; "Only returns public photos and videos"; "You cannot request the `username` field" [M7][M8]. Even with access, a post cannot be attributed to an account by username.

### Instagram mentions and tags: limited

- With `instagram_business_basic` and `instagram_business_manage_comments`, an app can find media where our own professional account was tagged or @mentioned (`GET /<IG_ID>/tags`). Standard Access is enough "if your app serves Instagram Professional accounts you own or manage" [M9][M10].
- Limits: "Mentions on Stories are not supported"; private media is not returned; no webhook is sent when the media's creator is private [M9][M10].
- Whether this works end to end for posts by non-role accounts while the Meta app is in Development mode is unconfirmed.

### Instagram own-account media read: feasible for one demo account

- Instagram API with Instagram Login serves professional accounts (Business or Creator) [M11]. "My app is only for a business I own or manage": Standard Access, App Review "Not required" [M5]. Standard Access permissions "can only be requested from app users who have a role on the requesting app" [M12].
- A token generated in the App Dashboard is long-lived (60 days). `GET https://graph.instagram.com/v27.0/<IG_ID>/media` lists the account's media; each media object has `timestamp` and `permalink` [M11][M13].
- Stories are not in `/media`: "Story IG Media not supported, use the `GET /<IG_USER_ID>/stories` endpoint" [M14]. The stories page documents Facebook Login permissions only, and stories "are only available for 24 hours" [M15]. Reading stories with an Instagram Login token is unconfirmed.
- `media_product_type` (`FEED`, `STORY`, `REELS`) is "Available for Instagram API with Facebook Login only" [M13]. With Instagram Login, detect a new item by `timestamp` instead.
- Result: for the demo account, a backend function can confirm that a new reel or feed video appeared after the share started. This does not extend to attendees without Advanced Access and App Review [M5][M12].

### TikTok Display API: possible in sandbox, with caveats

- `POST https://open.tiktokapis.com/v2/video/list/` with scope `video.list` returns "the given user's public TikTok video posts", sorted by `create_time` descending. Video objects carry `create_time`, `video_description` and `share_url` [T8][T9].
- It needs a Login Kit authorisation from the user. In sandbox, target users can be authorised "if you want to use Login Kit and the other products dependent on it" [T6]. That the Display API works in sandbox is implied, not stated. Unconfirmed.
- No hashtag-search API was found in the pages read. Other TikTok APIs were not investigated.

## 5. Truly verifiable, only looks verified, setup cost

| Option | What is truly verified | What only looks verified | Setup cost |
| --- | --- | --- | --- |
| Share sheet + `completionWithItemsHandler` | The user picked a service and that service reported it finished | "Posted to Instagram/TikTok" | None. About an hour including the SwiftUI wrapper |
| `ShareLink` | Nothing | Everything | None |
| Instagram Stories or Reels scheme | Instagram was opened with our video | That the user published | Meta App ID (minutes). Reels also needs a Live Meta app (same-day feasibility unconfirmed). Stories video is capped at 20 seconds |
| TikTok Share Kit callback | TikTok reported posted, draft, cancelled or failed, on the device | Server-grade proof (the response is unsigned) | TikTok developer app, sandbox, universal link and hosted association file, photo-library save. Production review: several days to two weeks |
| Instagram own-account media read | A new media object exists on our linked professional account | Proof for any attendee | Meta app (Business type), professional Instagram account added to it, dashboard token, one backend function. 1 to 3 hours |
| Instagram mentions/tags of a festival account | A public post tagged or @mentioned our account | Story shares; private accounts | As above plus `instagram_business_manage_comments`; Development-mode behaviour unconfirmed |
| Instagram hashtag search | Public posts with a hashtag in the last 24 hours, without usernames | Attribution to a person | App Review plus business verification. Not in a day |
| TikTok Display API | A new public video on an authorised account | Anything for non-authorised users | Login Kit plus sandbox target user; production needs review |

## 6. Ranked recommendation: one phone, live on stage, built in under a day

1. **Share sheet with `completionWithItemsHandler`, wrapped for SwiftUI.** Award points when `completed == true` and `activityType` is not `nil`. Works offline from Meta and TikTok, needs no registration, and cannot fail on stage for an external reason. Name it honestly in the UI and the pitch: "share completed", not "post verified". Do not use `ShareLink`.
2. **Stretch, the one real check: Instagram own-account media read.** Make the demo phone's Instagram account a professional account linked to our Meta app. After the share, a backend function reads `/<IG_ID>/media` and looks for an item with a `timestamp` after the share started. Use it as an extra "verified on Instagram" state on top of option 1, never as the gate for points, so venue network or a Meta outage cannot break the demo. Share to Reels or feed, not Stories.
3. **Optional polish: a direct "Share to Instagram" button** using the Stories or Reels scheme. It shortens the on-stage flow but adds no verification. Stories needs only the App ID but caps video at 20 seconds; Reels needs a Live Meta app.
4. **Only with spare hours: TikTok Share Kit in sandbox.** It has the best client-side signal, but three unknowns sit on the critical path (sandbox behaviour of Share Kit, universal-link setup, first-time portal setup). Keep option 1 as the fallback.
5. **Do not attempt:** Instagram hashtag search, production TikTok review, or any scheme that claims to verify arbitrary attendees' posts.

## Unconfirmed items

- Exact `activityType` strings for Instagram's and TikTok's share extensions.
- That `completeRequest` on an extension always surfaces as `completed == true`, and any concrete `completed == false` with a post.
- Current (2026) behaviour of Instagram's and TikTok's share extensions on cancel; the only report is from 2019.
- Pasteboard key for a Stories background video.
- Whether the Stories scheme needs a Live Meta app, whether the Reels scheme works for role users in Development mode, and whether a permission-less Meta app can go Live the same day.
- Share Kit behaviour with sandbox credentials; when the Share Kit success response is sent; what happens if the user stays in TikTok.
- Display API in sandbox; reading stories with an Instagram Login token; mentions/tags from non-role accounts in Development mode.

## Sources

Apple Developer Documentation (no page dates; availability as listed on each page):

- [A1] `UIActivityViewController.CompletionWithItemsHandler`, iOS 8.0+: https://developer.apple.com/documentation/uikit/uiactivityviewcontroller/completionwithitemshandler-swift.typealias
- [A2] `completionWithItemsHandler` property: https://developer.apple.com/documentation/uikit/uiactivityviewcontroller/completionwithitemshandler-swift.property
- [A3] `UIActivity.activityDidFinish(_:)`: https://developer.apple.com/documentation/uikit/uiactivity/activitydidfinish(_:)
- [A4] `NSExtensionContext.completeRequest(returningItems:completionHandler:)` and `cancelRequest(withError:)`: https://developer.apple.com/documentation/foundation/nsextensioncontext
- [A5] `UIActivity.ActivityType` constants: https://developer.apple.com/documentation/uikit/uiactivity/activitytype-swift.struct
- [A6] Apple Developer Forums thread 77776 (posts from May 2017 and January 2019; developer reports, no Apple reply): https://developer.apple.com/forums/thread/77776
- [A7] `ShareLink`, iOS 16.0+: https://developer.apple.com/documentation/swiftui/sharelink
- [A8] `ShareLink.init(item:subject:message:preview:)`: https://developer.apple.com/documentation/swiftui/sharelink/init(item:subject:message:preview:)
- [A9] `UIApplication.open(_:options:completionHandler:)`: https://developer.apple.com/documentation/uikit/uiapplication/open(_:options:completionhandler:)

Meta for Developers (no page dates; API samples use Graph API v27.0):

- [M1] Sharing to Stories: https://developers.facebook.com/documentation/instagram-platform/sharing-to-stories
- [M2] Instagram Sharing to Reels From iOS: https://developers.facebook.com/documentation/ios/sharing-to-reels-instagram
- [M3] Sharing to Feed: https://developers.facebook.com/documentation/instagram-platform/sharing-to-feed
- [M4] App Modes: https://developers.facebook.com/docs/development/build-and-test/app-modes
- [M5] App Review for Instagram API: https://developers.facebook.com/documentation/instagram-platform/app-review
- [M6] Instagram Public Content Access feature: https://developers.facebook.com/docs/features-reference/instagram-public-content-access
- [M7] IG Hashtag Search: https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-hashtag-search
- [M8] IG Hashtag recent media: https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-hashtag/recent-media
- [M9] Mentions, Instagram API with Instagram Login: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/mentions
- [M10] IG User tags: https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/tags
- [M11] Get started with Instagram API with Instagram Login: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/get-started
- [M12] Access Levels: https://developers.facebook.com/docs/graph-api/overview/access-levels
- [M13] IG Media reference: https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media
- [M14] IG User media: https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
- [M15] IG User stories: https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/stories

TikTok for Developers (page dates as shown on each page):

- [T1] Share Kit iOS quickstart, last updated November 26, 2026: https://developers.tiktok.com/doc/share-kit-ios-quickstart-v2
- [T2] Mobile SDK iOS quickstart, last updated November 30, 2026: https://developers.tiktok.com/doc/mobile-sdk-ios-quickstart
- [T3] TikTok OpenSDK for iOS source, tag v2.5.0, `Sources/TikTokOpenShareSDK/Public/TikTokShareResponse.swift` and `Package.swift`: https://github.com/tiktok/tiktok-opensdk-ios
- [T4] Getting started FAQ, last updated November 30, 2026: https://developers.tiktok.com/doc/getting-started-faq
- [T5] App Review Guidelines, last updated November 30, 2026: https://developers.tiktok.com/doc/app-review-guidelines
- [T6] Add a Sandbox, last updated November 30, 2026: https://developers.tiktok.com/doc/add-a-sandbox
- [T7] Content Publishing overview (no date shown): https://developers.tiktok.com/doc/content-publishing-landing
- [T8] Display API, List Videos, last updated November 26, 2026: https://developers.tiktok.com/doc/tiktok-api-v2-video-list
- [T9] Video Object, last updated November 26, 2026: https://developers.tiktok.com/doc/tiktok-api-v2-video-object
