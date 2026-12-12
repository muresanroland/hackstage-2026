import XCTest
@testable import StatuetteHunt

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
        var store = AttendeeStore.sample(onboarded: true)
        store.signIn = { throw URLError(.notConnectedToInternet) }
        let launch = await store.launch()
        XCTAssertEqual(launch, .failed)
    }

    func testFailedReadOfTheAttendeeDocumentMeansRetry() async {
        var store = AttendeeStore.sample(onboarded: true)
        store.isOnboarded = { _ in throw URLError(.notConnectedToInternet) }
        let launch = await store.launch()
        XCTAssertEqual(launch, .failed)
    }
}
