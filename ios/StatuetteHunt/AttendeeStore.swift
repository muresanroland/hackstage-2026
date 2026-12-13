import FirebaseAuth
import FirebaseCore
import FirebaseFirestore
import Foundation
import Observation

/// What the app shows after launch.
enum Launch: Equatable {
    case loading
    case failed
    case onboarding(attendeeId: String)
    case tabs
}

/// One change from the listeners: a whole collection or document as it now is.
enum StoreUpdate {
    case hints([String: Position])
    case attendee(Attendee)
    case statuettes([String: MyStatuette])
    case rewards([Reward])
}

/// The only type that talks to Firebase and the routes. Previews and tests use `sample`.
/// It never reads statuettes, brands, scans, completions or counters.
@MainActor @Observable
final class AttendeeStore {
    /// Every hint, by hint id.
    private(set) var hints: [String: Position] = [:]
    /// attendees/<attendee id>.
    private(set) var attendee: Attendee?
    /// The attendee's "my statuette" documents, by statuette id.
    private(set) var statuettes: [String: MyStatuette] = [:]
    /// Every reward, cheapest first.
    private(set) var rewards: [Reward] = []
    /// Fetched, not listened to: set by `refreshLeaderboard`.
    private(set) var leaderboard: Leaderboard?
    /// Set by `listen`.
    private(set) var attendeeId: String?

    /// Signs in anonymously unless already signed in; returns the attendee id.
    var signIn: () async throws -> String
    /// Whether attendees/<attendeeId> exists.
    var isOnboarded: (_ attendeeId: String) async throws -> Bool
    /// Writes attendees/<attendeeId> with exactly nickname and ageBand.
    var onboard: (_ attendeeId: String, _ nickname: String, _ ageBand: String) async throws -> Void
    /// Listens to every hint, the attendee document, the attendee's "my statuette" documents and the rewards.
    var updates: (_ attendeeId: String) -> AsyncThrowingStream<StoreUpdate, Error>
    /// The top 20 by points earned, and the rank of an attendee with these points earned.
    var fetchLeaderboard: (_ pointsEarned: Int) async throws -> Leaderboard
    /// POST /api/scan. Throws RouteError.unknownStatuette (404) or .notOnboarded (409).
    var scan: (_ statuetteId: String) async throws -> ScanAnswer
    /// POST /api/verify-share. Throws RouteError.nothingToComplete (409).
    var verifyShare: (_ statuetteId: String, _ network: Network) async throws -> CompletionAnswer
    /// POST /api/complete: a Follow with answers nil, a Quiz with the option picked per question.
    /// Throws RouteError.nothingToComplete or .wrongAnswers (409).
    var complete: (_ statuetteId: String, _ answers: [Int]?) async throws -> CompletionAnswer

    init(
        signIn: @escaping () async throws -> String,
        isOnboarded: @escaping (_ attendeeId: String) async throws -> Bool,
        onboard: @escaping (_ attendeeId: String, _ nickname: String, _ ageBand: String) async throws -> Void,
        updates: @escaping (_ attendeeId: String) -> AsyncThrowingStream<StoreUpdate, Error>,
        fetchLeaderboard: @escaping (_ pointsEarned: Int) async throws -> Leaderboard,
        scan: @escaping (_ statuetteId: String) async throws -> ScanAnswer,
        verifyShare: @escaping (_ statuetteId: String, _ network: Network) async throws -> CompletionAnswer,
        complete: @escaping (_ statuetteId: String, _ answers: [Int]?) async throws -> CompletionAnswer
    ) {
        self.signIn = signIn
        self.isOnboarded = isOnboarded
        self.onboard = onboard
        self.updates = updates
        self.fetchLeaderboard = fetchLeaderboard
        self.scan = scan
        self.verifyShare = verifyShare
        self.complete = complete
    }

    /// Signs in, then reads the attendee document once: missing means onboarding, present means the tabs.
    func launch() async -> Launch {
        do {
            let attendeeId = try await signIn()
            return try await isOnboarded(attendeeId) ? .tabs : .onboarding(attendeeId: attendeeId)
        } catch {
            return .failed
        }
    }

    /// Keeps the store current until the calling task is cancelled or a listener fails.
    func listen(attendeeId: String) async throws {
        self.attendeeId = attendeeId
        for try await update in updates(attendeeId) {
            switch update {
            case .hints(let value): hints = value
            case .attendee(let value): attendee = value
            case .statuettes(let value): statuettes = value
            case .rewards(let value): rewards = value
            }
        }
    }

    /// Fetches the leaderboard, ranking the attendee by their points earned.
    func refreshLeaderboard() async throws {
        leaderboard = try await fetchLeaderboard(attendee?.pointsEarned ?? 0)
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
        },
        updates: { attendeeId in
            AsyncThrowingStream { continuation in
                let db = Firestore.firestore()
                let send = { (update: () throws -> StoreUpdate) in continuation.yield(with: Result(catching: update)) }
                let listeners = [
                    db.collection("hints").addSnapshotListener { snapshot, error in
                        send { .hints(try byId(documents(snapshot, error), Position.self)) }
                    },
                    attendeeDocument(attendeeId).addSnapshotListener { snapshot, error in
                        send {
                            guard let snapshot else { throw error ?? URLError(.unknown) }
                            return .attendee(try snapshot.data(as: Attendee.self))
                        }
                    },
                    attendeeDocument(attendeeId).collection("statuettes").addSnapshotListener { snapshot, error in
                        send { .statuettes(try byId(documents(snapshot, error), MyStatuette.self)) }
                    },
                    db.collection("rewards").order(by: "price").addSnapshotListener { snapshot, error in
                        send {
                            .rewards(try documents(snapshot, error).map { document in
                                var reward = try document.data(as: Reward.self)
                                reward.id = document.documentID
                                return reward
                            })
                        }
                    },
                ]
                continuation.onTermination = { _ in listeners.forEach { $0.remove() } }
            }
        },
        fetchLeaderboard: { pointsEarned in
            let board = Firestore.firestore().collection("leaderboard")
            let top = try await board.order(by: "pointsEarned", descending: true).limit(to: 20).getDocuments()
            let ahead = try await board.whereField("pointsEarned", isGreaterThan: pointsEarned).count.getAggregation(source: .server)
            return Leaderboard(
                top: try top.documents.map { document in
                    var entry = try document.data(as: LeaderboardEntry.self)
                    entry.id = document.documentID
                    return entry
                },
                rank: ahead.count.intValue + 1
            )
        },
        scan: { statuetteId in
            try await post("api/scan", ["statuetteId": statuetteId])
        },
        verifyShare: { statuetteId, network in
            try await post("api/verify-share", ["statuetteId": statuetteId, "network": network.rawValue])
        },
        complete: { statuetteId, answers in
            try await post("api/complete", CompleteBody(statuetteId: statuetteId, answers: answers))
        }
    )

    /// The body of POST /api/complete; answers is left out when nil.
    private struct CompleteBody: Encodable {
        var statuetteId: String
        var answers: [Int]?
    }

    /// The demo attendee with `points` as balance and points earned, ranked 2,150th (1,300th from 950 points earned,
    /// after the stage's gold completion), their two statuettes (Vega at silver with its gold Video share next,
    /// Orion at bronze with its silver Quiz next), 100 hints and the seeded rewards.
    static func sample(onboarded: Bool, points: Int = 450) -> AttendeeStore {
        AttendeeStore(
            signIn: { "sample-attendee" },
            isOnboarded: { _ in onboarded },
            onboard: { _, _, _ in },
            updates: { _ in
                AsyncThrowingStream { continuation in
                    let others = (0..<98).map { i in ("h\(i)", Position(x: 10 + Double(i * 37 % 76), y: 20 + Double(i * 61 % 76))) }
                    continuation.yield(.hints(Dictionary(uniqueKeysWithValues: others).merging(
                        ["h7k2q9": Position(x: 31, y: 65), "h3m8x1": Position(x: 57, y: 33)]
                    ) { $1 }))
                    continuation.yield(.attendee(Attendee(nickname: "nova", ageBand: "25-34", balance: points, pointsEarned: points, claimed: 2)))
                    continuation.yield(.statuettes(["S001": .sampleVega, "S002": .sampleOrion]))
                    continuation.yield(.rewards([
                        Reward(id: "drink", name: "A drink", price: 300, brandId: "ursus", offeredBy: "Ursus"),
                        Reward(id: "merch", name: "Festival merch", price: 800, brandId: "coca-cola", offeredBy: "Coca-Cola"),
                        Reward(id: "backstage", name: "Backstage upgrade", price: 2000, brandId: nil, offeredBy: "Nibiru"),
                    ]))
                    continuation.finish()
                }
            },
            fetchLeaderboard: { pointsEarned in
                let nicknames = "luna orbit comet_kid stardust mira apollo nebula rocketman ziggy cosmo halley pixel astra quasar dune echo sol kepler ion juno"
                let top = nicknames.split(separator: " ").enumerated().map { index, nickname in
                    LeaderboardEntry(id: "seed-\(index + 1)", nickname: String(nickname), pointsEarned: 4850 - index * 100)
                }
                return Leaderboard(top: top, rank: pointsEarned >= 950 ? 1300 : 2150)
            },
            scan: { _ in throw RouteError.unknownStatuette },
            verifyShare: { _, _ in throw RouteError.nothingToComplete },
            complete: { _, _ in throw RouteError.nothingToComplete }
        )
    }

    /// Configures Firebase once, at the first sign-in, so previews and tests never start it.
    private static let configured: Void = FirebaseApp.configure()

    private static func attendeeDocument(_ attendeeId: String) -> DocumentReference {
        Firestore.firestore().collection("attendees").document(attendeeId)
    }

    private static func documents(_ snapshot: QuerySnapshot?, _ error: Error?) throws -> [QueryDocumentSnapshot] {
        guard let snapshot else { throw error ?? URLError(.unknown) }
        return snapshot.documents
    }

    private static func byId<Document: Decodable>(_ documents: [QueryDocumentSnapshot], _ type: Document.Type) throws -> [String: Document] {
        Dictionary(uniqueKeysWithValues: try documents.map { ($0.documentID, try $0.data(as: type)) })
    }

    /// Posts to a route with the attendee's Firebase ID token as bearer.
    private static func post<Answer: Decodable>(_ path: String, _ body: some Encodable) async throws -> Answer {
        guard let attendee = Auth.auth().currentUser else { throw RouteError.unauthenticated }
        var request = URLRequest(url: Config.routesBaseURL.appending(path: path))
        request.httpMethod = "POST"
        request.setValue("Bearer \(try await attendee.getIDToken())", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(body)
        let (data, response) = try await URLSession.shared.data(for: request)
        return try routeAnswer(data, status: (response as? HTTPURLResponse)?.statusCode ?? 0)
    }
}

/// The demo attendee's statuettes in the sample store, as contract/samples/scan-offered-gold.json and scan-offered-silver.json have them.
extension MyStatuette {
    static let sampleVega = MyStatuette(
        statuetteId: "S001", hintId: "h7k2q9", name: "Vega", brandId: "coca-cola", brandName: "Coca-Cola", tier: .silver,
        completed: [
            CompletedChallenge(tier: .bronze, kind: .follow, title: "Follow Coca-Cola on Instagram", at: Date(timeIntervalSince1970: 1_797_084_300)),
            CompletedChallenge(tier: .silver, kind: .quiz, title: "Coca-Cola quiz", at: Date(timeIntervalSince1970: 1_797_088_800)),
        ],
        next: NextChallenge(
            tier: .gold, kind: .videoShare, title: "Your video with the astronaut",
            line: "Take a selfie, get your video with the astronaut, and share it.", points: 500, video: "coca-cola-nibiru"
        ),
        position: Position(x: 31, y: 65), scans: 3
    )

    static let sampleOrion = MyStatuette(
        statuetteId: "S002", hintId: "h3m8x1", name: "Orion", brandId: "red-bull", brandName: "Red Bull", tier: .bronze,
        completed: [
            CompletedChallenge(tier: .bronze, kind: .follow, title: "Follow Red Bull on Instagram", at: Date(timeIntervalSince1970: 1_797_084_300)),
        ],
        next: NextChallenge(
            tier: .silver, kind: .quiz, title: "Red Bull quiz", line: "Answer three questions about the brand.", points: 250,
            quiz: [
                QuizQuestion(question: "In which country was Red Bull founded?", options: ["Germany", "Austria", "Switzerland"]),
                QuizQuestion(question: "In which year was the first can of Red Bull sold?", options: ["1987", "1997", "2007"]),
                QuizQuestion(question: "What does Red Bull give you, by its slogan?", options: ["Power", "Energy", "Wings"]),
            ]
        ),
        position: Position(x: 57, y: 33), scans: 2
    )
}
