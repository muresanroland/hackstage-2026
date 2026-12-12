import FirebaseAuth
import FirebaseCore
import FirebaseFirestore

/// What the app shows after launch.
enum Launch: Equatable {
    case loading
    case failed
    case onboarding(attendeeId: String)
    case tabs
}

/// The only type that talks to Firebase. Previews and tests use `sample`.
struct AttendeeStore {
    /// Signs in anonymously unless already signed in; returns the attendee id.
    var signIn: () async throws -> String
    /// Whether attendees/<attendeeId> exists.
    var isOnboarded: (_ attendeeId: String) async throws -> Bool
    /// Writes attendees/<attendeeId> with exactly nickname and ageBand.
    var onboard: (_ attendeeId: String, _ nickname: String, _ ageBand: String) async throws -> Void

    /// Signs in, then reads the attendee document once: missing means onboarding, present means the tabs.
    func launch() async -> Launch {
        do {
            let attendeeId = try await signIn()
            return try await isOnboarded(attendeeId) ? .tabs : .onboarding(attendeeId: attendeeId)
        } catch {
            return .failed
        }
    }

    static let firebase = AttendeeStore(
        signIn: {
            _ = configured
            if let attendee = Auth.auth().currentUser { return attendee.uid }
            return try await Auth.auth().signInAnonymously().user.uid
        },
        isOnboarded: { attendeeId in
            try await attendeeDocument(attendeeId).getDocument().exists
        },
        onboard: { attendeeId, nickname, ageBand in
            // ponytail: offline, this waits for the server instead of failing; add a timeout if that shows on stage.
            try await attendeeDocument(attendeeId).setData(["nickname": nickname, "ageBand": ageBand])
        }
    )

    static func sample(onboarded: Bool) -> AttendeeStore {
        AttendeeStore(
            signIn: { "sample-attendee" },
            isOnboarded: { _ in onboarded },
            onboard: { _, _, _ in }
        )
    }

    /// Configures Firebase once, at the first sign-in, so previews and tests never start it.
    private static let configured: Void = FirebaseApp.configure()

    private static func attendeeDocument(_ attendeeId: String) -> DocumentReference {
        Firestore.firestore().collection("attendees").document(attendeeId)
    }
}
