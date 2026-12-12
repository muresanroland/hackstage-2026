import Foundation

/// The one place for configuration.
enum Config {
    /// Base URL of the routes POST /api/scan and POST /api/verify-share.
    /// Placeholder until the web app is deployed.
    static let routesBaseURL = URL(string: "https://example.invalid")!

    /// The Meta app id, needed to share a video to Instagram stories.
    /// Empty until the Meta app is registered.
    static let metaAppId = ""
}
