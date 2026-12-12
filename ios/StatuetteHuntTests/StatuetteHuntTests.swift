import CoreNFC
import XCTest
@testable import StatuetteHunt

@MainActor
final class StatuetteHuntTests: XCTestCase {
    func testNicknameIsTrimmedAndHasOneToSixteenCharacters() {
        let sixteen = String(repeating: "a", count: 16)
        XCTAssertEqual(validNickname("  Vega \n"), "Vega")
        XCTAssertEqual(validNickname(sixteen), sixteen)
        XCTAssertEqual(validNickname(" " + sixteen + " "), sixteen)
        XCTAssertNil(validNickname(""))
        XCTAssertNil(validNickname("   "))
        XCTAssertNil(validNickname(sixteen + "a"))
    }

    func testMissingAttendeeDocumentMeansOnboarding() async {
        let launch = await AttendeeStore.sample(onboarded: false).launch()
        XCTAssertEqual(launch, .onboarding(attendeeId: "sample-attendee"))
    }

    func testExistingAttendeeDocumentMeansTabs() async {
        let launch = await AttendeeStore.sample(onboarded: true).launch()
        XCTAssertEqual(launch, .tabs)
    }

    func testFailedSignInMeansRetry() async {
        let store = AttendeeStore.sample(onboarded: true)
        store.signIn = { throw URLError(.notConnectedToInternet) }
        let launch = await store.launch()
        XCTAssertEqual(launch, .failed)
    }

    func testFailedReadOfTheAttendeeDocumentMeansRetry() async {
        let store = AttendeeStore.sample(onboarded: true)
        store.isOnboarded = { _ in throw URLError(.notConnectedToInternet) }
        let launch = await store.launch()
        XCTAssertEqual(launch, .failed)
    }

    /// Every file in contract/samples/ (a folder reference in the test target) decodes into its model.
    func testEveryContractSampleDecodes() throws {
        let folder = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "samples", withExtension: nil))
        let files = try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)
        XCTAssertFalse(files.isEmpty)
        for file in files {
            let data = try Data(contentsOf: file)
            let name = file.lastPathComponent
            if name.hasPrefix("error-") {
                _ = try routeDecoder.decode(ErrorAnswer.self, from: data)
            } else if name.hasPrefix("scan-") {
                _ = try routeDecoder.decode(ScanAnswer.self, from: data)
            } else if name.hasPrefix("verify-share") {
                _ = try routeDecoder.decode(VerifyShareAnswer.self, from: data)
            } else {
                XCTFail("No model for \(name)")
            }
        }
    }

    func testScanAnswerHoldsTheContractValues() throws {
        let answer: ScanAnswer = try routeAnswer(sample("scan-offered-gold"), status: 200)
        XCTAssertEqual(answer.offered, .gold)
        XCTAssertEqual(answer.statuette.next?.kind, .videoShare)
        XCTAssertEqual(answer.statuette.next?.video, "coca-cola-nibiru")
        XCTAssertEqual(answer.statuette.position, Position(x: 31, y: 65))
        XCTAssertNil(answer.statuette.completed[0].video)
        XCTAssertEqual(answer.statuette.completed[0].at, Date(timeIntervalSince1970: 1_797_084_300))
    }

    func testRouteErrorsAreTyped() throws {
        XCTAssertThrowsError(try routeAnswer(sample("error-unknown-statuette"), status: 404) as ScanAnswer) {
            XCTAssertEqual($0 as? RouteError, .unknownStatuette)
        }
        XCTAssertThrowsError(try routeAnswer(sample("error-not-onboarded"), status: 409) as ScanAnswer) {
            XCTAssertEqual($0 as? RouteError, .notOnboarded)
        }
        XCTAssertThrowsError(try routeAnswer(sample("error-nothing-to-complete"), status: 409) as VerifyShareAnswer) {
            XCTAssertEqual($0 as? RouteError, .nothingToComplete)
        }
        XCTAssertThrowsError(try routeAnswer(Data("<html>".utf8), status: 502) as ScanAnswer) {
            XCTAssertEqual(($0 as? URLError)?.code, .badServerResponse)
        }
    }

    func testAbsentAttendeeFieldsMeanZeroOrEmpty() throws {
        let attendee = try JSONDecoder().decode(Attendee.self, from: Data(#"{"nickname":"Vega","ageBand":"25-34"}"#.utf8))
        XCTAssertEqual(attendee, Attendee(nickname: "Vega", ageBand: "25-34"))
    }

    func testListeningKeepsTheStoreCurrent() async throws {
        let store = AttendeeStore.sample(onboarded: true)
        try await store.listen(attendeeId: "sample-attendee")
        XCTAssertEqual(store.hints["h7k2q9"], Position(x: 31, y: 65))
        XCTAssertEqual(store.attendee?.pointsEarned, 450)
        XCTAssertEqual(store.attendee?.claimed, 2)
        XCTAssertEqual(store.attendeeId, "sample-attendee")
        XCTAssertEqual(store.rewards.map(\.id), ["drink", "merch", "backstage"])
    }

    func testOwnRowIsAddedBelowOnlyWhenOutsideTheTop() {
        let top = [
            LeaderboardEntry(id: "a", nickname: "luna", pointsEarned: 900),
            LeaderboardEntry(id: "b", nickname: "orbit", pointsEarned: 700),
            LeaderboardEntry(id: "c", nickname: "mira", pointsEarned: 700),
            LeaderboardEntry(id: "d", nickname: "sol", pointsEarned: 500),
        ]
        let inside = leaderboardRows(Leaderboard(top: top, rank: 2), me: top[2])
        XCTAssertEqual(inside.map(\.entry.id), ["a", "b", "c", "d"])
        XCTAssertEqual(inside.map(\.rank), [1, 2, 2, 4])

        let me = LeaderboardEntry(id: "me", nickname: "nova", pointsEarned: 450)
        let outside = leaderboardRows(Leaderboard(top: top, rank: 2150), me: me)
        XCTAssertEqual(outside.map(\.entry.id), ["a", "b", "c", "d", "me"])
        XCTAssertEqual(outside.last?.rank, 2150)
    }

    func testRedeemNeedsTheWholePriceAndOtherwiseShowsWhatIsMissing() {
        let merch = Reward(id: "merch", name: "Festival merch", price: 800, offeredBy: "Coca-Cola")
        XCTAssertEqual(merch.missing(450), 350)
        XCTAssertEqual(merch.missing(799), 1)
        XCTAssertEqual(merch.missing(800), 0)
        XCTAssertEqual(merch.missing(950), 0)
    }

    func testNextMilestoneIsTheFirstAboveTheClaimedCount() {
        XCTAssertEqual(nextMilestone(2).claimed, 5)
        XCTAssertEqual(nextMilestone(5).claimed, 10)
        XCTAssertEqual(nextMilestone(10).bonus, 2500)
        XCTAssertEqual(nextMilestone(100).claimed, 100)
    }

    func testTheStatuetteIdIsTheFirstTextRecord() throws {
        let link = try XCTUnwrap(NFCNDEFPayload.wellKnownTypeURIPayload(string: "https://example.com"))
        let text = try XCTUnwrap(NFCNDEFPayload.wellKnownTypeTextPayload(string: "S001", locale: Locale(identifier: "en")))
        let other = try XCTUnwrap(NFCNDEFPayload.wellKnownTypeTextPayload(string: "S002", locale: Locale(identifier: "en")))
        XCTAssertEqual(statuetteId(in: NFCNDEFMessage(records: [link, text, other])), "S001")
        XCTAssertNil(statuetteId(in: NFCNDEFMessage(records: [link])))
    }

    func testTheMapLeavesOutTheHintsOfClaimedStatuettesOnly() throws {
        let scanned: ScanAnswer = try routeAnswer(sample("scan-offered-gold"), status: 200)
        var claimed = scanned.statuette
        var unclaimed = scanned.statuette
        unclaimed.statuetteId = "S002"
        unclaimed.hintId = "scanned"
        unclaimed.tier = nil
        unclaimed.position = nil
        let hints = [claimed.hintId: Position(x: 30, y: 64), "scanned": Position(x: 50, y: 50), "never": Position(x: 70, y: 40)]
        XCTAssertEqual(
            unclaimedHints(hints, statuettes: [claimed.statuetteId: claimed, "S002": unclaimed]),
            ["scanned": Position(x: 50, y: 50), "never": Position(x: 70, y: 40)]
        )
        claimed.tier = nil
        XCTAssertEqual(unclaimedHints(hints, statuettes: [claimed.statuetteId: claimed]), hints)
    }

    private func sample(_ name: String) throws -> Data {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: name, withExtension: "json", subdirectory: "samples"))
        return try Data(contentsOf: url)
    }
}
