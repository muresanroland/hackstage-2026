# How can the backend verify that an attendee shared the video on Instagram or TikTok?

Research ticket, reframed: the iOS app does not verify the share. The backend (a Next.js API route) does, when the attendee presses "verify".

All sources were read on 2026-12-12. Each claim carries a source tag such as [M1]; the list is at the end. "Observed" means a live call to a public endpoint made today. "Unconfirmed" means no primary source read today states it.

## Short answer

- **Pasting a post URL proves almost nothing.** Instagram oEmbed confirms only that a public, embeddable post exists at that URL; it returns no author and no caption. TikTok oEmbed returns no author or caption either, and answered HTTP 200 for a made-up video ID.
- **Connecting the account by OAuth is the one real proof.** With the attendee's token the backend can list that account's own posts with timestamp and caption. Both platforms allow this without review for accounts attached to our developer app (Meta: Standard Access for role accounts; TikTok: sandbox target users).
- **For real attendees, OAuth needs review.** Meta: App Review plus business verification, and only Instagram professional accounts can connect. TikTok: app review, "several days to two weeks".
- **Brand-side lookups are narrow.** Instagram hashtag search needs App Review and returns no usernames. Reading posts that tag the brand account is possible with the brand's own token. TikTok has no brand-side lookup for commercial apps.
- **Stories are close to unverifiable.** They are excluded from oEmbed, hashtag search, tag and mention lookups, and the normal media list. A share that must be verified has to be a Reel or feed post. (Decided later, in "What is the run-of-show on stage, and what is the fallback?": the demo posts a story, and its Verify is a stub that checks nothing.)

## 1. Attendee pastes the post URL (oEmbed)

### Instagram oEmbed

- Endpoint: `GET https://graph.facebook.com/v27.0/instagram_oembed?url=<post URL>`. Accepts `/p/{shortcode}/`, `/reel/{shortcode}/` and profile URLs [M1].
- Auth: none needed since 2026-06-15 ("the Meta oEmbed APIs can be called without an access token"; App Review "will no longer be required to embed public Meta content") [M2]. Tokenless limit: 1,000 requests per hour [M1].
- Returns: `version`, `provider_name`, `provider_url`, `type`, `width`, `html`. Nothing else [M3]. `author_name` and the thumbnail fields were removed on 2025-11-03 [M4]. Meta states "No personal data is shared through these endpoints" [M2].
- Observed: a valid public post returns those six fields; the `html` contains the permalink but no author name and no caption text (the embed script fills those in a browser). A made-up shortcode returns HTTP 400 "Media Not Found".
- Limits: "Posts on private, inactive, and age-restricted Instagram accounts are not supported", accounts that disabled embeds are not supported, "Stories are not supported" [M1].
- Policy: the endpoint is "only meant to be used for embedding". Using its metadata "for any purpose other than providing a front-end view" is "strictly prohibited", including "deriving information about pages, posts, and videos" [M1]. Using it as a verification signal conflicts with this.
- What it truly proves: a public, embeddable post or reel exists at that URL. Not the author, not the caption or hashtag, not that it is our video. Any attendee can paste someone else's URL.

### TikTok oEmbed

- Endpoint: `GET https://www.tiktok.com/oembed?url=<video URL>`. The page shows no authentication and documents only the `url` parameter. It also says "Embed Videos will be deprecated soon" [T1].
- Returns (documented example and observed): `version`, `type`, `width`, `height`, `html`, `provider_url`, `provider_name`, `embed_product_id`, `embed_type`. No author, title or caption field [T1].
- Observed: a made-up video ID under a real username returned HTTP 200 with a normal-looking embed. The endpoint does not check that the video exists.
- What it truly proves: nothing beyond the URL having the right shape.

### A pasted URL is still useful as a selector

With an OAuth token (section 2), the URL tells the backend which post to check: match the Instagram `permalink`, or pass the TikTok video ID to `/v2/video/query/`, which "verifies that the videos belong to the user" [T2]. The proof then comes from the token, not the URL.

## 2. Attendee connects their account (OAuth)

### Instagram API with Instagram Login

- Who can connect: Instagram professional accounts only (Business or Creator). "To use the APIs, your app users must have an Instagram professional account" [M5]. Most attendees have personal accounts and cannot connect at all.
- Flow: `https://www.instagram.com/oauth/authorize` with scope `instagram_business_basic`, then a code exchange at `https://api.instagram.com/oauth/access_token`, then a long-lived token (60 days) [M6]. "Web or mobile Web is the only platform that currently supports Instagram API with Instagram Login" [M7], so the app opens a web login and a Next.js API route receives the redirect.
- What the backend reads: `GET https://graph.instagram.com/v27.0/<IG_ID>/media` lists the account's media; each object has `timestamp`, `permalink`, `caption`, `media_type` [M8][M9]. `media_product_type` is "Available for Instagram API with Facebook Login only" [M9].
- What it truly proves: this account published this media at this time with this caption. It does not prove the media is our generated video unless the backend also compares content.
- Access without review: Standard Access covers "Instagram professional accounts you own or manage and have added to your app in the App Dashboard"; App Review "Not required" [M6][M7]. The dashboard step: "Add an Instagram account. This account must be public. Multiple accounts can be added for multiple testers" [M10]. A token can also be generated directly in the dashboard with no login flow [M8].
- Access for real attendees: Advanced Access, which "requires App Review and Business Verification" [M5]. Review duration is not stated on the pages read. Unconfirmed.
- Setup: Meta developer account, Business-type app with the Instagram product [M10], demo account switched to professional and public and added as tester, one Next.js API route. 1 to 3 hours.
- Usable in a day for one demo account: yes.
- Meta now recommends "Instagram API with Unified Login" for new integrations; it requires a business portfolio [M11]. Not needed for the demo.

### TikTok Login Kit plus Display API

- Flow (web): `https://www.tiktok.com/v2/auth/authorize/` with `client_key`, `scope`, `response_type=code`, `redirect_uri`, `state`. Redirect URIs must be registered, absolute, `https`, static [T3]. Flow (iOS SDK): `TikTokAuthRequest(scopes:redirectURI:)`, where the redirect "must be a universal link"; the app sends the `code` and PKCE verifier to the server [T4]. Access token lifetime 2 hours, refresh token 180 days [T5].
- Scopes: `user.info.basic` (open_id, display name), `video.list` ("Read a user's public videos on TikTok") [T6][T7]. `username` needs `user.info.profile` [T8].
- What the backend reads: `POST https://open.tiktokapis.com/v2/video/list/` returns the user's public videos sorted by `create_time` descending; video objects carry `id`, `create_time`, `video_description`, `share_url` [T9][T10]. `POST /v2/video/query/` takes up to 20 video IDs and "verifies that the videos belong to the user" [T2].
- What it truly proves: this account has a public video with this ID, creation time and description. Private or friends-only posts are not listed.
- Access without review: sandbox mode lets you "try out integrations" without review; up to 10 target accounts, each one a TikTok account we own and log in with; a target user can take up to an hour to appear; excluded are only the "Content Posting API for public videos" and the Data Portability API [T11]. That the Display API works in sandbox is implied, not stated. Unconfirmed.
- Access for real attendees: app review. "App review may take several days to two weeks after submission"; it needs a public website with privacy policy and terms and a demo video, and "Apps that are still in development or testing will not be approved" [T12][T13].
- Setup: TikTok developer app, sandbox, Login Kit with a registered `https` redirect, target user, one Next.js API route. 2 to 4 hours, with the sandbox question open.
- Usable in a day for one demo account: probably; test the sandbox first.

## 3. Brand-side lookups (no attendee login)

### Instagram hashtag search

- Requires App Review for the "Instagram Public Content Access" feature, which "is only available with business verification" [M12][M13].
- Limits: 30 unique hashtags per rolling 7 days; `recent_media` returns only public media from the last 24 hours; "You cannot request the `username` field"; "Hashtags on Stories are not supported" [M12][M14].
- What it truly proves: some public account posted with the hashtag. It cannot name the account.
- Usable in a day: no.

### Posts that tag or mention the brand's account

- `GET /<IG_ID>/tags` returns media "in which your app user's Instagram professional account has been tagged by another Instagram user". Private media is not returned. It accepts `posted_after`, which is "rolling out gradually" [M15].
- Caption @mentions: `mentioned_media` needs the media ID, which arrives through a webhook [M16]. Webhooks require the app to be "published or Live", and Advanced Access under Instagram Login [M17]. So caption mentions are not available in a day; photo or video tags can be polled.
- Permissions: `instagram_business_basic` and `instagram_business_manage_comments`; Standard Access when the brand account is one we own [M18].
- What it truly proves: a public account published media that tags the brand. Whether the response identifies the posting account, and whether media from accounts with no role on the app is returned under Standard Access, are unconfirmed. Meta warns that under Standard Access "some features might not work properly" [M5].
- Usable in a day: maybe. Cheap to test once the Meta app exists, because it uses the brand's own token.

### Business Discovery

- `GET /<IG_USER_ID>?fields=business_discovery.username(<USERNAME>)` reads another account's public data and media. Only Business or Creator targets, only with Facebook Login (needs a Facebook Page), permissions `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement` [M19].
- Proves a named professional account's post exists. Useless for personal accounts. Standard Access behaviour unconfirmed.

### TikTok

- No brand-side hashtag or mention lookup exists for commercial apps in the pages read. The Research API answers "No" to creators, advertisers and commercial users [T14]. The only TikTok route is the user's own OAuth (section 2).

## 4. Stories versus Reels and feed

| Check | Reel or feed post | Story |
| --- | --- | --- |
| Instagram oEmbed | Supported for public posts | "Stories are not supported" [M1] |
| Own media via OAuth | `GET /<IG_ID>/media` [M8] | Not in `/media`; separate `GET /<IG_USER_ID>/stories`, documented with Facebook Login permissions, and stories "are only available for 24 hours" [M20][M21]. With an Instagram Login token: unconfirmed |
| Hashtag search | Public media, last 24 hours | "Hashtags on Stories are not supported" [M12] |
| Tags and caption mentions | `/tags`, `mentioned_media` | "Mentions on Stories are not supported" [M16][M18] |
| Story @mention of the brand | Not applicable | Arrives as a direct message to the brand: the `messages` webhook lists the attachment type `story_mention` [M22]. Needs `instagram_business_manage_messages`, a Live app and Advanced Access under Instagram Login [M17][M23] |

- Polling the brand inbox through the Conversations API works with Standard Access for an account we own [M24]. Whether a story mention is identifiable there is unconfirmed.
- TikTok: whether TikTok Stories appear in `/v2/video/list/` is unconfirmed.
- Consequence: the story-mention webhook is the only documented Story check, and it is not available in a day.

## 5. What each option proves, cost, and one-day usability

| Option | Truly proves | Does not prove | Setup | Usable in a day, one demo account |
| --- | --- | --- | --- | --- |
| Instagram oEmbed on a pasted URL | A public embeddable post exists at the URL | Author, caption, hashtag | None | Yes, but weak and against the stated use limit |
| TikTok oEmbed on a pasted URL | Nothing | Even existence | None | Yes, but worthless as proof |
| Instagram OAuth, own media list | This account posted this media at this time with this caption | That it is our video; anything for personal accounts | Meta app, professional public tester account, token, one function. 1 to 3 hours | Yes |
| TikTok Login Kit plus Display API | This account has this public video, time and description | Private posts; that it is our video | TikTok app, sandbox, redirect, target user. 2 to 4 hours | Probably (sandbox unconfirmed) |
| Instagram `/tags` on the brand account | A public account tagged the brand in media | Stories; private accounts; possibly the poster's identity | Same Meta app plus one permission | Maybe (Standard Access unconfirmed) |
| Instagram hashtag search | A public post carries the hashtag | Who posted it; Stories | App Review plus business verification | No |
| Instagram story-mention webhook | An account mentioned the brand in a story | Nothing for Reels or feed | Live app, Advanced Access | No |
| Instagram Business Discovery | A named professional account's post exists | Anything for personal accounts | Facebook Login, Page | Unlikely |

## 6. Ranked recommendation: one phone, live on stage, built in under a day

1. **Instagram, connected demo account, check the media list on "verify".** Make the demo Instagram account professional and public and add it as a tester on our Meta app. On "verify", the route calls `/<IG_ID>/media` with `caption,permalink,timestamp,media_type` and accepts a media object whose `timestamp` is later than the video's generation time and whose caption contains the hunt's code or hashtag. Share as a Reel or feed post, not a Story. Retry for some seconds: how fast a new reel appears in the list is unconfirmed. This is a true backend verification for that account.
2. **Spike `/tags` on the brand account for 30 minutes.** Same Meta app. If it returns a post from an account with no role on the app, it is the only path that could reach real attendees without their login, and it is the honest answer to "how does this scale". If it does not, drop it.
3. **TikTok with Login Kit and `/v2/video/list/` in sandbox, only with spare hours.** Same pattern as option 1. First confirm that a sandbox target user can authorise and that the list call returns data. Keep Instagram as the demo path.
4. **Pasted URL plus oEmbed: at most a selector or a format check.** Never award points on it. TikTok oEmbed accepts invented IDs.
5. **Do not attempt in a day:** Instagram hashtag search, the story-mention webhook, production review on either platform, or any claim that arbitrary attendees are verified.

What to say on stage: the verification is real for accounts connected to our app; opening it to every attendee needs Meta App Review with business verification (professional accounts only) and TikTok app review of several days to two weeks.

## 7. iOS side, for context only

The app cannot supply proof, which is why verification sits in the backend.

- `UIActivityViewController.completionWithItemsHandler`: `completed` is "`true` if the service was performed", as reported by the chosen service when the sheet closes [A1]. Developers have reported `true` after a cancel inside Instagram and WhatsApp [A2]. What the user does later in the target app is invisible.
- SwiftUI `ShareLink` has no completion callback [A3].
- Instagram's Stories and Reels URL schemes hand over the video and document no callback. Stories needs a Facebook App ID; Reels needs a Live Meta app [M25][M26].
- TikTok Share Kit returns a response that separates posted, draft, cancelled and failed, but the SDK builds it from unsigned callback-URL parameters and defaults to success when they are missing [T15][T16]. A backend cannot trust it.

## Unconfirmed items

- How long Meta App Review and business verification take.
- Whether `/tags` under Standard Access returns media from accounts with no role on the app, and whether it identifies the poster.
- Reading stories with an Instagram Login token; whether story mentions are identifiable through the Conversations API.
- How quickly a new reel appears in `/<IG_ID>/media`.
- Display API and Login Kit behaviour in TikTok sandbox; whether TikTok Stories appear in `/v2/video/list/`.
- Business Discovery under Standard Access.
- The oEmbed observations are today's behaviour of live endpoints; only the field lists are documented.

## Sources

Meta for Developers (API samples use Graph API v27.0; pages carry no date unless noted):

- [M1] Embed an Instagram Post: https://developers.facebook.com/documentation/instagram-platform/oembed
- [M2] Blog, "Introducing Tokenless Access to Meta oEmbed APIs", 2026-06-15: https://developers.facebook.com/blog/post/2026/06/15/tokenless-access-to-meta-oembed-apis/
- [M3] Graph API reference, Instagram oEmbed: https://developers.facebook.com/docs/graph-api/reference/instagram-oembed
- [M4] Blog, "oEmbed Updates", 2025-04-08, updated 2025-10-08: https://developers.facebook.com/blog/post/2025/04/08/oembed-updates/
- [M5] Instagram Platform overview: https://developers.facebook.com/documentation/instagram-platform/overview
- [M6] Business Login for Instagram: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login
- [M7] App Review for Instagram API: https://developers.facebook.com/documentation/instagram-platform/app-review
- [M8] Get started with Instagram API with Instagram Login: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/get-started
- [M9] IG Media reference: https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media
- [M10] Create a Meta app for the Instagram API: https://developers.facebook.com/documentation/instagram-platform/create-an-instagram-app
- [M11] Instagram API with Unified Login: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login
- [M12] Hashtag Search guide: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/hashtag-search
- [M13] Instagram Public Content Access feature: https://developers.facebook.com/docs/features-reference/instagram-public-content-access
- [M14] IG Hashtag recent media: https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-hashtag/recent-media
- [M15] IG User tags: https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/tags
- [M16] IG User mentioned media: https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/mentioned_media
- [M17] Set up Instagram Webhooks: https://developers.facebook.com/documentation/instagram-platform/webhooks/setup
- [M18] Mentions, Instagram API with Instagram Login: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/mentions
- [M19] IG User Business Discovery: https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery
- [M20] IG User media: https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
- [M21] IG User stories: https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/stories
- [M22] Instagram webhook notification examples: https://developers.facebook.com/documentation/instagram-platform/webhooks/examples
- [M23] Instagram webhook fields and permissions: https://developers.facebook.com/documentation/instagram-platform/webhooks/fields
- [M24] Get Conversations: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/conversations-api
- [M25] Sharing to Stories: https://developers.facebook.com/documentation/instagram-platform/sharing-to-stories
- [M26] Instagram Sharing to Reels From iOS: https://developers.facebook.com/documentation/ios/sharing-to-reels-instagram

TikTok for Developers (page dates as shown on each page):

- [T1] Embed Videos (oEmbed), last updated November 26, 2026: https://developers.tiktok.com/doc/embed-videos
- [T2] Display API, Query Videos, last updated November 26, 2026: https://developers.tiktok.com/doc/tiktok-api-v2-video-query
- [T3] Login Kit for Web, last updated November 26, 2026: https://developers.tiktok.com/doc/login-kit-web
- [T4] Login Kit iOS quickstart, last updated November 26, 2026: https://developers.tiktok.com/doc/login-kit-ios-quickstart
- [T5] User access token management, last updated November 30, 2026: https://developers.tiktok.com/doc/oauth-user-access-token-management
- [T6] Scopes reference (no date shown): https://developers.tiktok.com/doc/tiktok-api-scopes
- [T7] Display API overview, last updated November 26, 2026: https://developers.tiktok.com/doc/display-api-overview
- [T8] Get User Info, last updated November 25, 2026: https://developers.tiktok.com/doc/tiktok-api-v2-get-user-info
- [T9] Display API, List Videos, last updated November 26, 2026: https://developers.tiktok.com/doc/tiktok-api-v2-video-list
- [T10] Video Object, last updated November 26, 2026: https://developers.tiktok.com/doc/tiktok-api-v2-video-object
- [T11] Add a Sandbox, last updated November 30, 2026: https://developers.tiktok.com/doc/add-a-sandbox
- [T12] Getting started FAQ, last updated November 30, 2026: https://developers.tiktok.com/doc/getting-started-faq
- [T13] App Review Guidelines, last updated November 30, 2026: https://developers.tiktok.com/doc/app-review-guidelines
- [T14] Research API FAQ, last updated September 1, 2026: https://developers.tiktok.com/doc/research-api-faq
- [T15] Share Kit iOS quickstart, last updated November 26, 2026: https://developers.tiktok.com/doc/share-kit-ios-quickstart-v2
- [T16] TikTok OpenSDK for iOS source, tag v2.5.0, `Sources/TikTokOpenShareSDK/Public/TikTokShareResponse.swift`: https://github.com/tiktok/tiktok-opensdk-ios

Apple Developer:

- [A1] `UIActivityViewController.CompletionWithItemsHandler`, iOS 8.0+: https://developer.apple.com/documentation/uikit/uiactivityviewcontroller/completionwithitemshandler-swift.typealias
- [A2] Apple Developer Forums thread 77776 (posts from May 2017 and January 2019; developer reports, no Apple reply): https://developer.apple.com/forums/thread/77776
- [A3] `ShareLink`, iOS 16.0+: https://developer.apple.com/documentation/swiftui/sharelink
