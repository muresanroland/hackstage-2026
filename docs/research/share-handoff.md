# How does the iOS app hand the video to Instagram and TikTok, and what registration does that need?

Research for ticket `hackstage-2026-afr.18`. It covers the two buttons at the end of a Video share challenge: "Share to Instagram", which the presenter presses on stage, and "Share to TikTok", which is shown but not pressed.

All sources were read on 2026-12-12. Each claim carries a source tag such as [M1]; the list is at the end. "Not documented" means no primary source read today states it. "Device test" means it can only be learned by trying it on the stage phone.

## Short answer

- **Instagram: a custom URL scheme plus the pasteboard.** The app puts the video's bytes on the general pasteboard and opens `instagram-stories://share?source_application=<Meta app ID>`. Instagram opens its story composer with the video loaded; the attendee presses the post button [M1].
- **A 10-second vertical video fits.** Meta's limits for a story background video: H.264, H.265 or WebM, up to 1080p, up to 20 seconds, under 50 MB recommended [M1].
- **Registration: a Meta app ID, nothing reviewed.** A Meta developer account and an app created "without a use case" give an app ID [M4][M5]. About 15 minutes. The Stories page asks for no App Review and no approval [M1].
- **Instagram does not hand the attendee back.** No source describes Instagram returning to the calling app after posting or cancelling. The presenter comes back by hand: one swipe right along the bottom edge of the screen [A5].
- **One gap in Meta's page.** The Stories page lists the background video but never names its pasteboard key. Meta's Reels page and Facebook Stories page name it: `com.instagram.sharedSticker.backgroundVideo` [M2][M3]. Whether that key loads a video into the story composer is the first device test.
- **TikTok: only Share Kit is documented, and it is not worth building.** It needs a registered TikTok app, the OpenSDK package, the video saved to the photo library first, and a universal link back to the app [T1][T2][T4]. For a button nobody presses on stage, build the button and nothing behind it.

## 1. Share to Instagram

### Mechanism

- Meta's steps: check that the app can open Instagram's scheme, put the content on the pasteboard, open the scheme [M1].
- URL: `instagram-stories://share?source_application=<Meta app ID>` [M1].
- Content goes on `UIPasteboard.general` with `setItems(_:options:)` and an expiry of five minutes in Meta's samples [M1][A3].
- Keys the Stories page shows in code: `com.instagram.sharedSticker.backgroundImage`, `.stickerImage`, `.backgroundTopColor`, `.backgroundBottomColor` [M1].
- The Stories page's data table lists a "Background video asset" of type `NSData` but shows no key and no video sample [M1]. The key appears in two sibling Meta pages:
  - Instagram Sharing to Reels, Swift sample: `com.instagram.sharedSticker.backgroundVideo`, opened with `instagram-reels://share` [M2].
  - Facebook Sharing to Stories: `com.facebook.sharedSticker.backgroundVideo`, with the same wording and limits as the Instagram Stories row [M3].
- So the story video key is `com.instagram.sharedSticker.backgroundVideo` by Meta's own naming, but not stated on the Stories page. **Device test.**
- The app ID travels in the URL for Stories (`source_application`). The Reels sample passes it on the pasteboard instead (`com.instagram.sharedSticker.appID`) [M1][M2]. For a story, follow the Stories page.

### Does it accept a 10-second vertical video?

- Yes by the stated limits: "Data for video asset in a supported format (H.264, H.265, WebM). Videos can be 1080p and up to 20 seconds in duration. Under 50 MB recommended." [M1]
- No aspect ratio is stated for video. For images the page recommends 9:16 or 9:18, and says the background layer fills the screen [M1]. A 1080 x 1920 H.264 `.mp4` is the safe choice.
- The video is passed as bytes (`Data`), so the bundled file is read into memory. At 10 seconds this is a few megabytes.

### Registration

- "Beginning in January 2023, you must provide a Facebook AppID to share content to Instagram Stories." Without it the attendee sees "The app you shared from doesn't currently support sharing to Stories" [M1][M6].
- Meta's announcement asks for "a registered Facebook App with Basic settings configured"; an existing app ID can be reused [M6].
- Getting one:
  1. Register as a Meta developer: log in with a Facebook account, accept the terms, confirm a phone number and an email by code [M4].
  2. Create an app. "You can also Create an app without a use case to obtain an app ID" [M5].
- Time: about 15 minutes, no waiting on Meta. The Stories page and the announcement mention no App Review, no business verification and no approval [M1][M6].
- **Not documented for Stories: whether the Meta app must be live.** New Meta apps start in Development mode [M7]. The Reels page says "You must Go Live with your Meta app before your app users can share content" [M2]; the Stories page has no such line. **Device test**: try with the app in Development mode first. If Instagram shows the "doesn't currently support sharing to Stories" error, press Go live in the dashboard (Publish > Go live) [M8]. Going live needs these Basic settings filled in: display name, contact email, Terms of Service URL, app icon, category, app purpose [M9]. That adds about 30 minutes. Meta describes App Review as approval of permissions and features [M8]; this app requests none, so no review should apply.
- The Facebook SDK is not needed. The Stories samples use only `UIPasteboard` and `UIApplication` [M1].

### What to declare in the app

- `Info.plist`: add `instagram-stories` to `LSApplicationQueriesSchemes` [M1].
- Why: `canOpenURL(_:)` "always returns false for undeclared schemes". `open(_:options:completionHandler:)` is not bound by that list and reports failure through its completion handler [A1][A2].
- Nothing else: no URL type for the app, no entitlement, no usage description. The app writes to the pasteboard, which needs no permission.

### What the attendee sees in Instagram

- Documented: Instagram "receives this content and load it in the story composer so the User can publish it", and the attendee "can edit and publish it" [M1]. So one press of the share button in the composer posts it. The exact buttons are not documented. **Device test.**
- A possible system prompt. "In iOS 16 and later, programmatic pasting raises a user alert that prompts the user for approval before the app gains access to pasteboard contents" [A4]. Instagram reads the pasteboard on our behalf, so the stage phone may show "Instagram would like to paste from <app name>" with Allow and Don't Allow. Whether it appears for this hand-off is a **device test**.
- Turning the prompt off. Secondary sources only (MacRumors, Apple Community threads) describe a per-app setting, Settings > Instagram > Paste from Other Apps > Allow, added in iOS 16.1 and shown only after the app has asked once. No Apple page read today documents it. **Device test**: trigger the prompt once in rehearsal, then look for the setting.
- The pasteboard is shared with nearby devices on the same Apple account unless the `localOnly` option is set [A3]. Set it, so the video is not pushed to a laptop next to the stage.

### How the attendee gets back to the app

- **Instagram returning by itself: not documented, assume no.** The Instagram Stories page says nothing about what happens after posting or cancelling [M1]. Only the Facebook Stories page mentions linking back, and that is about the Facebook app [M3].
- Apple has no API for it either: "There's no general API-level solution to this problem", but iOS "typically displays a 'Back to Xxx' button on the top left of the target app's screen after a URL transition" (Apple DTS engineer, 2016, about iOS 9) [A6]. No current Apple page read today describes that button, and it may be gone once the presenter has moved through Instagram's screens. **Device test.**
- The dependable way back, documented for Face ID iPhones: "swipe right along the bottom edge of the screen" to return to the previous app [A5].
- So the stage sequence is: press "Share to Instagram", (allow paste, if asked), press the post button in the composer, swipe right along the bottom edge, press Verify. Three or four touches outside the app.
- The app cannot tell whether the story was posted or cancelled; nothing comes back. It should show "Shared to Instagram? Press Verify" as soon as the button is pressed, so the screen is already right when the presenter returns.

### Instagram not installed or not signed in

- Not installed: `canOpenURL` returns false [A1]. Meta's sample leaves this branch as "Handle error cases" [M1]. Show one line of text, for example "Instagram is not installed".
- Not signed in: not documented. The pasteboard items expire five minutes after the press [M1][A3]. **Device test**, but for the stage simply sign in beforehand.
- The story goes to whichever account is active in Instagram on the stage phone. Not documented; follows from Instagram receiving the content with no account information from us.

### Posting on stage: time, waiting, clean-up

- **Upload time: not documented.** By arithmetic only: 10 seconds of 1080 x 1920 H.264 at 4 to 6 Mbit/s is 5 to 8 MB. On a 5 Mbit/s uplink that is 8 to 13 seconds; on a 20 Mbit/s uplink, 2 to 3 seconds. Crowded venue networks are slower. **Device test** on the venue's network, on mobile data and on Wi-Fi.
- **Whether the presenter must wait before leaving Instagram: not documented.** As a general rule iOS gives an app that leaves the foreground only limited time to finish work (not checked against a source today), so an upload cut short may wait until Instagram is opened again. The demo does not depend on it: Verify is a stub. To make sure the story really is posted, wait in Instagram until the upload indicator finishes, and time that in rehearsal. **Device test.**
- A smaller file helps both: encode the bundled video once at 1080 x 1920 or 720 x 1280, H.264, around 4 Mbit/s.
- **Removing a story after a rehearsal.** Instagram Help Center, "Delete your Instagram story": open your story from the top of Feed, tap More at the bottom right of the photo or video, tap Delete [I1]. The help page did not render for the tools used today; the steps were read from a search result quoting it. Check once on the phone.

### What can make "really post a story on stage" slow or fragile

- The paste permission alert appearing on the projector.
- A slow or dropped upload on the venue network.
- Instagram signed out, on the wrong account, or showing an update or login screen on launch.
- The Meta app ID being rejected (the "doesn't currently support sharing to Stories" error), if Development mode turns out not to be enough.
- The video key not loading a video in the story composer (the gap in Meta's page).
- The presenter posting, then looking for a way back: rehearse the swipe along the bottom edge.

All six are settled by one rehearsal on the stage phone, with the stage account, on the venue network.

## 2. Share to TikTok

### The cheapest documented way

- The only documented route from an iOS app into TikTok with a video is **Share Kit**, part of the TikTok OpenSDK [T1][T4]. There is no documented URL scheme plus pasteboard route like Instagram's. The schemes TikTok names (`snssdk1233`, `snssdk1180`) are given only "to check if TikTok is installed" [T2][T4].
- What Share Kit needs:
  - A registered app on TikTok for Developers with Share Kit added as a product, and its client key in `Info.plist` (`TikTokClientKey`, and as a URL scheme) [T1][T2].
  - `LSApplicationQueriesSchemes`: `tiktokopensdk`, `tiktoksharesdk`, `snssdk1180`, `snssdk1233` [T2].
  - The Swift package `https://github.com/tiktok/tiktok-opensdk-ios` (latest release 2.5.0, September 2024) and URL handling in the app delegate [T2][T4].
  - The video in the photo library, not in the app bundle: the request takes "the local identifier of the video ... in the Photo Album", and "your app must have access to the user's photo library" [T1][T5]. So the app must first save the bundled video to Photos, which shows a permission prompt.
  - A redirect URI that is a universal link registered on the developer portal; "your app needs to support associated domain" [T5]. That means a web domain serving an association file.
- After a share, TikTok shows a dialog asking whether to return to the app or stay in TikTok [T1].

### Registration

- Register: developer account, "Connect an app", fill in icon, description, Terms of Service and Privacy Policy URLs, and for iOS the App Store URL and bundle ID, then submit for review [T3].
- The quickstart says "Upon approval, you will be provided with a client key and client secret" [T2]. The registration page lists the credentials on the app page without saying when they appear [T3].
- Review: "Your app must be published in the Apple App Store" and "Apps that are still in development or testing will not be approved" [T6]. The page gives no duration today; the earlier note `docs/research/share-verification.md` (branch `research/share-verification`) recorded TikTok's "several days to two weeks".
- Sandbox mode lets an app "try out integrations" without review [T7]. Whether Share Kit works with a sandbox client key is **not documented**.

### Is it worth building for this demo?

No. It is the larger half of the work (a package, a photo library save with a prompt, a universal link with a hosted file, a TikTok app registration with an open review question) for a button that is not pressed on stage.

## 3. Smallest thing to build for each button

### "Share to Instagram"

1. Create the Meta app and copy its app ID (15 minutes, section 1).
2. Add `instagram-stories` to `LSApplicationQueriesSchemes` in `Info.plist`.
3. Bundle the video as an H.264 `.mp4`, 1080 x 1920, about 10 seconds.
4. One function on the button. Adapted from Meta's Stories sample (Objective-C) and Reels sample (Swift) [M1][M2]; not yet run on a device:

```swift
func shareToInstagramStory() {
    guard let url = URL(string: "instagram-stories://share?source_application=\(metaAppID)"),
          UIApplication.shared.canOpenURL(url),
          let file = Bundle.main.url(forResource: "share", withExtension: "mp4"),
          let video = try? Data(contentsOf: file)
    else { message = "Instagram is not installed"; return }

    UIPasteboard.general.setItems(
        [["com.instagram.sharedSticker.backgroundVideo": video]],
        options: [.expirationDate: Date().addingTimeInterval(300), .localOnly: true])
    UIApplication.shared.open(url)
    awaitingVerify = true   // the screen now reads "Shared to Instagram? Press Verify"
}
```

5. Rehearse once on the stage phone and settle the device tests listed below.

No Facebook SDK, no backend call, no handling of a return from Instagram.

### "Share to TikTok"

The button, with the same look, which sets the same "Shared to TikTok? Press Verify" state and opens nothing. No registration, no package, no `Info.plist` entry. If it should visibly do something when pressed by mistake, one line opens TikTok without the video: `UIApplication.shared.open(URL(string: "https://www.tiktok.com/")!)`. Whether iOS routes that link into the TikTok app is a device test.

## Not verified in a primary source

- The pasteboard key for a story's background video. Named on Meta's Reels and Facebook Stories pages, not on the Instagram Stories page.
- Whether a Meta app in Development mode is accepted for Stories.
- Instagram's behaviour after posting or cancelling (no return to the app is assumed).
- The "Back to" link at the top left on current iOS (one Apple engineer's forum reply from 2016).
- The "Paste from Other Apps" setting (secondary sources only).
- Story upload time, and whether the upload continues after leaving Instagram.
- The steps for deleting a story (Instagram's help page read only through a search result).
- Whether Share Kit works with a TikTok sandbox client key.

## Only learnable on a device

1. Does the story composer open with the video loaded, using `com.instagram.sharedSticker.backgroundVideo`?
2. Is the Meta app ID accepted in Development mode?
3. Does the paste alert appear, and does Settings > Instagram > Paste from Other Apps exist afterwards?
4. Which button posts the story, and what does Instagram show next?
5. Does the swipe along the bottom edge (or a "Back to" link) return to the app in one move?
6. How long does the upload take on the venue network, and does it finish if the presenter leaves at once?
7. What happens with Instagram signed out?

## Sources

- [M1] Meta, Sharing to Stories (Instagram Platform): https://developers.facebook.com/docs/instagram-platform/sharing-to-stories
- [M2] Meta, Instagram Sharing to Reels From iOS: https://developers.facebook.com/docs/ios/sharing-to-reels-instagram/
- [M3] Meta, Sharing to Stories for iOS Developers (Facebook Stories): https://developers.facebook.com/docs/sharing/sharing-to-stories/ios-developers/
- [M4] Meta, Register as a Meta Developer: https://developers.facebook.com/documentation/development/register
- [M5] Meta, Create an App with Meta: https://developers.facebook.com/documentation/development/create-an-app
- [M6] Meta, Introducing an important update to Instagram Sharing to Stories (2022-10-10): https://developers.facebook.com/blog/post/2022/10/10/introducing-important-update-to-Instagram-sharing-to-stories/
- [M7] Meta, App Modes: https://developers.facebook.com/documentation/development/build-and-test/app-modes
- [M8] Meta, Publish: https://developers.facebook.com/documentation/development/release
- [M9] Meta, Basic Settings: https://developers.facebook.com/documentation/development/create-an-app/app-dashboard/basic-settings
- [A1] Apple, `canOpenURL(_:)`: https://developer.apple.com/documentation/uikit/uiapplication/canopenurl(_:)
- [A2] Apple, `open(_:options:completionHandler:)`: https://developer.apple.com/documentation/uikit/uiapplication/open(_:options:completionhandler:)
- [A3] Apple, `UIPasteboard` (general pasteboard, `setItems(_:options:)`, expiry and `localOnly` options): https://developer.apple.com/documentation/uikit/uipasteboard
- [A4] Apple, `UIPasteControl` (the iOS 16 paste alert): https://developer.apple.com/documentation/uikit/uipastecontrol
- [A5] Apple Support, Switch between open apps on iPhone: https://support.apple.com/guide/iphone/switch-between-open-apps-iph1a1f981ad/ios
- [A6] Apple Developer Forums, "How to switch back to previous app", reply by an Apple DTS engineer (April 2016): https://developer.apple.com/forums/thread/44037
- [I1] Instagram Help Center, Delete your Instagram story: https://help.instagram.com/554684988067878
- [T1] TikTok for Developers, Share Kit for iOS (updated 2026-11-26): https://developers.tiktok.com/doc/share-kit-ios-quickstart-v2
- [T2] TikTok for Developers, iOS Quickstart (updated 2026-11-30): https://developers.tiktok.com/doc/mobile-sdk-ios-quickstart
- [T3] TikTok for Developers, Register Your App (updated 2026-11-30): https://developers.tiktok.com/doc/getting-started-create-an-app
- [T4] TikTok OpenSDK for iOS, README: https://github.com/tiktok/tiktok-opensdk-ios
- [T5] TikTok OpenSDK for iOS, `TikTokShareRequest.swift`: https://github.com/tiktok/tiktok-opensdk-ios/blob/main/Sources/TikTokOpenShareSDK/Public/TikTokShareRequest.swift
- [T6] TikTok for Developers, App Review Guidelines (updated 2026-11-30): https://developers.tiktok.com/doc/app-review-guidelines
- [T7] TikTok for Developers, Add a Sandbox (updated 2026-11-30): https://developers.tiktok.com/doc/add-a-sandbox
