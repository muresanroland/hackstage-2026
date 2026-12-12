import SwiftUI

@main
struct StatuetteHuntApp: App {
    var body: some Scene {
        WindowGroup {
            // Unit tests are hosted in the app: they must not sign in or reach Firebase.
            if ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] == nil {
                RootView(store: .firebase)
            }
        }
    }
}

struct RootView: View {
    let store: AttendeeStore
    @State private var launch = Launch.loading
    @State private var attempt = 0

    var body: some View {
        Group {
            switch launch {
            case .loading:
                ProgressView()
            case .failed:
                ContentUnavailableView {
                    Label("Could not connect", systemImage: "wifi.slash")
                } description: {
                    Text("Check your connection and try again.")
                } actions: {
                    Button("Try again") {
                        launch = .loading
                        attempt += 1
                    }
                }
            case .onboarding(let attendeeId):
                OnboardingView(store: store, attendeeId: attendeeId) { launch = .tabs }
            case .tabs:
                TabsView(store: store).task {
                    do {
                        // Already signed in: this only returns the attendee id.
                        try await store.listen(attendeeId: store.signIn())
                    } catch {
                        launch = .failed
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.huntBackground)
        .tint(.huntPink)
        .preferredColorScheme(.dark)
        .task(id: attempt) { launch = await store.launch() }
    }
}

/// The colours of the screens prototype (`prototypes/ios-screens.html`): a near-grey night ramp and one pink accent.
extension Color {
    static let huntBackground = Color(red: 0.07, green: 0.07, blue: 0.09)
    static let huntPanel = Color(red: 0.09, green: 0.09, blue: 0.11)
    static let huntPink = Color(red: 1, green: 0.31, blue: 0.69)
}

#Preview("Onboarding") { RootView(store: .sample(onboarded: false)) }
#Preview("Tabs") { RootView(store: .sample(onboarded: true)) }
