import Foundation

/// The one place for configuration.
enum Config {
    /// Base URL of the routes POST /api/scan and POST /api/verify-share.
    /// The App Hosting backend `hackstage` (hackstage-2026-ek3.19).
    static let routesBaseURL = URL(string: "https://hackstage--hackstage-2026.europe-west4.hosted.app")!

    /// The Meta app id, needed to share a video to Instagram stories.
    static let metaAppId = "29193784106957391"
}
