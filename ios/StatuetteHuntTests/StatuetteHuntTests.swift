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
            } else if name.hasPrefix("verify-share") || name.hasPrefix("complete") {
                _ = try routeDecoder.decode(CompletionAnswer.self, from: data)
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
        XCTAssertThrowsError(try routeAnswer(sample("error-nothing-to-complete"), status: 409) as CompletionAnswer) {
            XCTAssertEqual($0 as? RouteError, .nothingToComplete)
        }
        XCTAssertThrowsError(try routeAnswer(sample("error-wrong-answers"), status: 409) as CompletionAnswer) {
            XCTAssertEqual($0 as? RouteError, .wrongAnswers)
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
        XCTAssertEqual(store.statuettes.keys.sorted(), ["S001", "S002"])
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

    func testZoomingInSplitsTheHintGroupsAndEveryHintIsInOneGroup() async throws {
        let store = AttendeeStore.sample(onboarded: true)
        try await store.listen(attendeeId: "sample-attendee")
        XCTAssertEqual(store.hints.count, 100)
        // The map filling an iPhone 15 Pro's Map tab at zoom 1.
        let map = CGSize(width: 955, height: 760)
        let zooms: [CGFloat] = [1, 1.3, 2, 4]
        let groups = zooms.map { hintGroups(store.hints, mapSize: map, zoom: $0) }
        XCTAssertLessThan(groups[0].count, groups[2].count)
        XCTAssertLessThan(groups[2].count, groups[3].count)
        XCTAssertEqual(groups[1], groups[0], "1.3 has not crossed the first step, 1.4")
        XCTAssertEqual(groups[3].count, 100, "At the deepest zoom every hint is its own circle")
        for zoomed in groups {
            XCTAssertEqual(zoomed.flatMap(\.hintIds).sorted(), store.hints.keys.sorted())
        }
        let pair = try XCTUnwrap(groups[0].first { $0.hintIds.count == 2 })
        let a = try XCTUnwrap(store.hints[pair.hintIds[0]])
        let b = try XCTUnwrap(store.hints[pair.hintIds[1]])
        XCTAssertEqual(pair.position, Position(x: (a.x + b.x) / 2, y: (a.y + b.y) / 2), "A number sits at its hints' average")
    }

    func testTheCollectionListsTheClaimedStatuettesAndCountsTheOthers() async throws {
        let store = AttendeeStore.sample(onboarded: true)
        try await store.listen(attendeeId: "sample-attendee")
        var scanned = MyStatuette.sampleOrion
        scanned.statuetteId = "S003"
        scanned.hintId = "h0"
        scanned.tier = nil
        let statuettes = store.statuettes.merging(["S003": scanned]) { $1 }
        let claimed = claimedStatuettes(statuettes)
        XCTAssertEqual(claimed.map(\.name), ["Vega", "Orion"])
        XCTAssertEqual(claimed.count, store.attendee?.claimed)
        XCTAssertEqual(claimed.map { $0.next?.kind }, [.videoShare, .quiz], "Vega's Video share and Orion's Quiz are available")
        XCTAssertEqual(store.hints.count, 100)
        XCTAssertEqual(unclaimedHints(store.hints, statuettes: statuettes).count, 98)
    }

    func testTheSampleStatuettesAreTheContractSamples() throws {
        let vega: ScanAnswer = try routeAnswer(sample("scan-offered-gold"), status: 200)
        let orion: ScanAnswer = try routeAnswer(sample("scan-offered-silver"), status: 200)
        XCTAssertEqual(vega.statuette, .sampleVega)
        XCTAssertEqual(orion.statuette, .sampleOrion)
        XCTAssertEqual(orion.statuette.next?.quiz?.count, 3)
    }

    /// A Video share's `video` names a file in the app; without it the challenge has nothing to play or share.
    func testTheVideosOfVegaAndOrionAreBundled() {
        for video in ["coca-cola-nibiru", "red-bull-nibiru"] {
            XCTAssertNotNil(Bundle.main.url(forResource: video, withExtension: "mp4"), video)
        }
    }

    func testThePreviewsCompletionAnswerIsTheContractSample() throws {
        let answer: CompletionAnswer = try routeAnswer(sample("verify-share"), status: 200)
        XCTAssertEqual(answer, .sample)
    }

    func testTheGoldScreenCountsFromTheBalanceBeforeVerify() throws {
        let rewards = [
            Reward(id: "drink", name: "A drink", price: 300, offeredBy: "Ursus"),
            Reward(id: "merch", name: "Festival merch", price: 800, offeredBy: "Coca-Cola"),
            Reward(id: "backstage", name: "Backstage upgrade", price: 2000, offeredBy: "Nibiru"),
        ]
        let gold = Completion(answer: .sample, tierBefore: .silver)
        XCTAssertEqual(gold.balanceBefore, 450)
        XCTAssertEqual(gold.nowAffordable(rewards).map(\.id), ["merch"])

        let again = Completion(answer: try routeAnswer(sample("verify-share-already-completed"), status: 200), tierBefore: .gold)
        XCTAssertEqual(again.balanceBefore, 950)
        XCTAssertEqual(again.nowAffordable(rewards), [])

        var claim = CompletionAnswer.sample
        claim.tier = .bronze
        claim.pointsAdded = 100
        claim.milestoneBonus = 500
        claim.balance = 2100
        XCTAssertEqual(Completion(answer: claim, tierBefore: nil).balanceBefore, 1500)
        XCTAssertEqual(Completion(answer: claim, tierBefore: nil).nowAffordable(rewards).map(\.id), ["backstage"])
    }

    func testTheSelfieThenAShareAskForVerify() throws {
        let challenge = try videoShare()
        XCTAssertEqual(challenge.step, .selfie)
        challenge.selfieTaken()
        XCTAssertEqual(challenge.step, .video(shared: nil))
        challenge.share(.tiktok)
        XCTAssertEqual(challenge.step, .video(shared: .tiktok))
        challenge.shareAgain()
        XCTAssertEqual(challenge.step, .video(shared: nil))
    }

    /// The simulator has no Instagram: the screen stays and says so.
    func testShareToInstagramWithoutInstagramSaysSo() throws {
        let challenge = try videoShare()
        challenge.selfieTaken()
        challenge.share(.instagram)
        XCTAssertEqual(challenge.alert, "Instagram is not installed")
        XCTAssertEqual(challenge.step, .video(shared: nil))
    }

    func testVerifyShowsTheGoldScreenWithTheLeaderboardBeforeAndAfter() async throws {
        let store = AttendeeStore.sample(onboarded: true)
        try await store.listen(attendeeId: "sample-attendee")
        var posted: (String, Network)?
        store.verifyShare = { statuetteId, network in
            posted = (statuetteId, network)
            return .sample
        }
        let challenge = try videoShare()
        challenge.selfieTaken()
        await challenge.verify(store)
        XCTAssertNil(posted, "Verify waits for a share press")

        challenge.share(.tiktok)
        await challenge.verify(store)
        XCTAssertEqual(posted?.0, "S001")
        XCTAssertEqual(posted?.1, .tiktok)
        XCTAssertEqual(challenge.step, .gold(Completion(answer: .sample, tierBefore: .silver, rankBefore: 2150, rankAfter: 1300)))
    }

    func testAFailedVerifyAsksForVerifyAgain() async throws {
        let store = AttendeeStore.sample(onboarded: true)
        store.verifyShare = { _, _ in throw URLError(.notConnectedToInternet) }
        let challenge = try videoShare()
        challenge.selfieTaken()
        challenge.share(.tiktok)
        await challenge.verify(store)
        XCTAssertEqual(challenge.step, .video(shared: .tiktok))
        XCTAssertNotNil(challenge.alert)
    }

    func testTheFollowAnswerBringsTheQuizWithoutItsAnswers() throws {
        let answer: CompletionAnswer = try routeAnswer(sample("complete"), status: 200)
        XCTAssertEqual(answer.tier, .bronze)
        XCTAssertEqual(answer.statuette.completed.map(\.kind), [.follow])
        XCTAssertEqual(answer.statuette.next?.kind, .quiz)
        XCTAssertEqual(answer.statuette.next?.quiz?.map(\.options.count), [3, 3])
    }

    /// Start shows only for what the app can run, as the server checks.
    func testOnlyAVideoShareWithItsVideoAFollowWithItsAccountAndAQuizWithQuestionsCanStart() throws {
        let video = try XCTUnwrap(MyStatuette.sampleVega.next)
        let quiz = try XCTUnwrap(try followQuiz(sample("complete")).statuette.next)
        var follow = video
        follow.kind = .follow
        follow.video = nil
        XCTAssertTrue(video.runnable)
        XCTAssertTrue(quiz.runnable)
        XCTAssertFalse(follow.runnable)
        follow.instagram = "cocacola"
        XCTAssertTrue(follow.runnable)

        var bare = video
        bare.video = nil
        XCTAssertFalse(bare.runnable)
        bare.kind = .quiz
        bare.quiz = []
        XCTAssertFalse(bare.runnable)
        bare.kind = .photo
        XCTAssertFalse(bare.runnable)
        bare.kind = .tryOut
        XCTAssertFalse(bare.runnable)
    }

    func testAFollowOpensInstagramThenVerifyCompletesItWithoutAnswers() async throws {
        let store = AttendeeStore.sample(onboarded: true)
        try await store.listen(attendeeId: "sample-attendee")
        let claim: CompletionAnswer = try routeAnswer(sample("complete"), status: 200)
        var posted: (String, [Int]?)?
        store.complete = { statuetteId, answers in
            posted = (statuetteId, answers)
            return claim
        }
        var statuette = claim.statuette
        statuette.tier = nil
        statuette.completed = []
        statuette.next = NextChallenge(tier: .bronze, kind: .follow, title: "Follow Coca-Cola on Instagram", line: "", points: 100, instagram: "cocacola")
        let challenge = FollowQuiz(statuette: statuette)
        var opened: URL?
        challenge.open = { opened = $0 }

        await challenge.send(store)
        XCTAssertNil(posted, "Verify waits for the follow")

        challenge.follow()
        XCTAssertEqual(opened, URL(string: "https://www.instagram.com/cocacola"), "The simulator has no Instagram: the web")
        XCTAssertEqual(challenge.step, .followed)
        await challenge.send(store)
        XCTAssertEqual(posted?.0, "S001")
        XCTAssertNil(posted?.1)
        XCTAssertEqual(challenge.step, .gold(Completion(answer: claim, tierBefore: nil, rankBefore: 2150, rankAfter: 2150)))
    }

    func testAQuizSendsOnlyWhenEveryQuestionIsAnsweredAndSaysSoWhenWrong() async throws {
        let store = AttendeeStore.sample(onboarded: true)
        var posted: [Int]??
        store.complete = { _, answers in
            posted = answers
            throw RouteError.wrongAnswers
        }
        let challenge = try followQuiz(sample("complete"))
        challenge.answers[0] = 0
        await challenge.send(store)
        XCTAssertNil(posted, "One question is not answered")

        challenge.answers[1] = 2
        await challenge.send(store)
        XCTAssertEqual(posted, .some([0, 2]))
        XCTAssertEqual(challenge.step, .ready)
        XCTAssertEqual(challenge.alert, "Not quite. Check your answers and try again.")
        XCTAssertEqual(challenge.answers, [0, 2], "The picks stay, to change one")
    }

    /// The Quiz on Vega that the Follow answer brings next.
    private func followQuiz(_ data: Data) throws -> FollowQuiz {
        let answer: CompletionAnswer = try routeAnswer(data, status: 200)
        return FollowQuiz(statuette: answer.statuette)
    }

    /// The Video share challenge of Vega, the stage statuette, as the scan sample offers it.
    private func videoShare() throws -> VideoShare {
        let scanned: ScanAnswer = try routeAnswer(sample("scan-offered-gold"), status: 200)
        return VideoShare(statuette: scanned.statuette)
    }

    private func sample(_ name: String) throws -> Data {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: name, withExtension: "json", subdirectory: "samples"))
        return try Data(contentsOf: url)
    }
}
