import Foundation

// The contract of the epic "Build the hackathon demo" (hackstage-2026-ek3), as the app reads it.
// The same shapes as web/contract/types.ts. Times are a Date: a Timestamp in a document,
// an ISO 8601 string in route JSON. Positions are in percent of the festival map image.

enum Tier: String, Decodable, CaseIterable {
    case bronze, silver, gold
}

enum ChallengeKind: String, Decodable {
    case follow = "Follow"
    case photo = "Photo"
    case quiz = "Quiz"
    case tryOut = "Try-out"
    case videoShare = "Video share"
}

enum Network: String {
    case instagram, tiktok
}

struct Position: Decodable, Hashable {
    var x: Double
    var y: Double
}

/// attendees/{attendeeId}. Absent server fields mean 0 or empty.
struct Attendee: Equatable {
    var nickname: String
    var ageBand: String
    var balance = 0
    var pointsEarned = 0
    var claimed = 0
    var scans = 0
    /// Brand ids; "organiser" stands for the organiser's own statuettes.
    var brandsScanned: [String] = []
}

extension Attendee: Decodable {
    private enum CodingKeys: String, CodingKey {
        case nickname, ageBand, balance, pointsEarned, claimed, scans, brandsScanned
    }

    init(from decoder: Decoder) throws {
        let fields = try decoder.container(keyedBy: CodingKeys.self)
        nickname = try fields.decode(String.self, forKey: .nickname)
        ageBand = try fields.decode(String.self, forKey: .ageBand)
        balance = try fields.decodeIfPresent(Int.self, forKey: .balance) ?? 0
        pointsEarned = try fields.decodeIfPresent(Int.self, forKey: .pointsEarned) ?? 0
        claimed = try fields.decodeIfPresent(Int.self, forKey: .claimed) ?? 0
        scans = try fields.decodeIfPresent(Int.self, forKey: .scans) ?? 0
        brandsScanned = try fields.decodeIfPresent([String].self, forKey: .brandsScanned) ?? []
    }
}

/// attendees/{attendeeId}/statuettes/{statuetteId}, "my statuette".
struct MyStatuette: Decodable, Hashable {
    var statuetteId: String
    var hintId: String
    var name: String
    /// nil when the organiser runs it.
    var brandId: String?
    /// "Nibiru" when the organiser runs it.
    var brandName: String
    /// nil before the claim.
    var tier: Tier?
    var completed: [CompletedChallenge]
    /// The next tier's challenge if it is released, else nil.
    var next: NextChallenge?
    /// nil until the claim.
    var position: Position?
    var scans: Int
}

extension MyStatuette: Identifiable {
    var id: String { statuetteId }
}

struct CompletedChallenge: Decodable, Hashable {
    var tier: Tier
    var kind: ChallengeKind
    var title: String
    var video: String?
    var at: Date
}

struct NextChallenge: Decodable, Hashable {
    var tier: Tier
    var kind: ChallengeKind
    var title: String
    var line: String
    var points: Int
    /// A bundled video's file name without extension, nil unless a Video share has one.
    var video: String?
    /// The Instagram account to follow, without the @, nil unless a Follow has one.
    var instagram: String?
    /// The questions without their answers, nil unless a Quiz has them.
    var quiz: [QuizQuestion]?
}

struct QuizQuestion: Decodable, Hashable {
    var question: String
    var options: [String]
}

extension NextChallenge {
    /// Whether the app can run it, as the server checks: a Video share with its video, a Follow with its account,
    /// a Quiz with its questions. Photo and Try-out are not in the app.
    var runnable: Bool {
        switch kind {
        case .videoShare: video != nil
        case .follow: instagram != nil
        case .quiz: !(quiz ?? []).isEmpty
        case .photo, .tryOut: false
        }
    }
}

/// leaderboard/{attendeeId}.
struct LeaderboardEntry: Decodable, Identifiable, Equatable {
    /// The attendee id: the document id, set by the store.
    var id = ""
    var nickname: String
    var pointsEarned: Int

    private enum CodingKeys: String, CodingKey { case nickname, pointsEarned }
}

/// The top 20 by points earned, and the attendee's rank: the entries with more points earned, plus one.
struct Leaderboard: Equatable {
    var top: [LeaderboardEntry]
    var rank: Int
}

/// rewards/{rewardId}.
struct Reward: Decodable, Identifiable, Equatable {
    /// The document id, set by the store.
    var id = ""
    var name: String
    var price: Int
    /// nil for the organiser.
    var brandId: String?
    /// Display name.
    var offeredBy: String

    private enum CodingKeys: String, CodingKey { case name, price, brandId, offeredBy }
}

// Routes

/// 200 of POST /api/scan.
struct ScanAnswer: Decodable, Equatable {
    var statuette: MyStatuette
    var offered: Tier?
}

/// 200 of POST /api/verify-share and POST /api/complete.
struct CompletionAnswer: Decodable, Equatable {
    var tier: Tier
    var pointsAdded: Int
    var milestoneBonus: Int
    var balance: Int
    var pointsEarned: Int
    var statuette: MyStatuette
    var alreadyCompleted: Bool
}

/// The error a route answers: 401, 400 (every route); 404 unknown_statuette, 409 not_onboarded (scan);
/// 409 nothing_to_complete (verify-share, complete); 409 wrong_answers (complete).
enum RouteError: String, Decodable, Error {
    case unauthenticated
    case badRequest = "bad_request"
    case unknownStatuette = "unknown_statuette"
    case notOnboarded = "not_onboarded"
    case nothingToComplete = "nothing_to_complete"
    case wrongAnswers = "wrong_answers"
}

struct ErrorAnswer: Decodable, Equatable {
    var error: RouteError
}

/// Decodes route JSON, whose times are ISO 8601 strings with milliseconds.
let routeDecoder: JSONDecoder = {
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .custom { decoder in
        let text = try decoder.singleValueContainer().decode(String.self)
        return try Date.ISO8601FormatStyle(includingFractionalSeconds: true).parse(text)
    }
    return decoder
}()

/// A route's answer on 200; otherwise throws the RouteError its body names.
func routeAnswer<Answer: Decodable>(_ data: Data, status: Int) throws -> Answer {
    guard status == 200 else {
        if let answer = try? routeDecoder.decode(ErrorAnswer.self, from: data) { throw answer.error }
        throw URLError(.badServerResponse)
    }
    return try routeDecoder.decode(Answer.self, from: data)
}
