import SwiftUI

/// The Follow and Quiz challenges, up to the Gold screen. A Follow opens the brand's Instagram account, then asks for
/// Verify, as the Video share does; a Quiz sends the option picked per question. Nothing is recorded until the server
/// completes it, so leaving halfway records nothing.
@MainActor @Observable
final class FollowQuiz {
    enum Step: Equatable {
        /// A Follow before its Instagram button, or a Quiz being answered.
        case ready
        /// A Follow after its Instagram button: Verify is next.
        case followed
        /// POST /api/complete is running.
        case sending
        case gold(Completion)
    }

    let statuette: MyStatuette
    private(set) var step: Step
    /// A Quiz's picked option per question, nil until picked.
    var answers: [Int?]
    var alert: String?
    /// Opens a URL; tests swap it so nothing leaves the app.
    var open: (URL) -> Void = { UIApplication.shared.open($0) }

    init(statuette: MyStatuette, step: Step = .ready) {
        self.statuette = statuette
        self.step = step
        answers = Array(repeating: nil, count: statuette.next?.quiz?.count ?? 0)
    }

    var isQuiz: Bool { statuette.next?.kind == .quiz }

    /// The brand's account in the Instagram app, or on the web without it. The screen asks for Verify at once,
    /// since nothing tells the app the follow happened.
    func follow() {
        guard let account = statuette.next?.instagram,
              let app = URL(string: "instagram://user?username=\(account)"),
              let web = URL(string: "https://www.instagram.com/\(account)")
        else { return }
        open(UIApplication.shared.canOpenURL(app) ? app : web)
        step = .followed
    }

    func followAgain() {
        step = .ready
    }

    /// Verify for a Follow, Send for a Quiz once every question has an answer; then the Gold screen.
    func send(_ store: AttendeeStore) async {
        let before = step
        let picked = answers.compactMap { $0 }
        guard isQuiz ? before == .ready && picked.count == answers.count : before == .followed else { return }
        step = .sending
        do {
            step = .gold(try await store.record(statuette) { try await store.complete(statuette.statuetteId, isQuiz ? picked : nil) })
        } catch RouteError.wrongAnswers {
            step = before
            alert = "Not quite. Check your answers and try again."
        } catch {
            step = before
            alert = isQuiz
                ? "Could not send your answers. Check your connection and try again."
                : "Could not verify your follow. Check your connection and try again."
        }
    }
}

/// The challenge over the whole screen, so the tab bar is hidden. `end` gets the statuette as it now is after Done,
/// or nil when the attendee leaves halfway.
struct FollowQuizChallenge: View {
    let store: AttendeeStore
    let end: (MyStatuette?) -> Void
    @State private var challenge: FollowQuiz

    init(store: AttendeeStore, statuette: MyStatuette, step: FollowQuiz.Step = .ready, end: @escaping (MyStatuette?) -> Void) {
        self.store = store
        self.end = end
        _challenge = State(initialValue: FollowQuiz(statuette: statuette, step: step))
    }

    var body: some View {
        NavigationStack {
            Group {
                if case .gold(let completion) = challenge.step {
                    GoldScreen(completion: completion, video: nil, claimed: store.attendee?.claimed ?? 0, rewards: store.rewards) {
                        end(completion.answer.statuette)
                    }
                } else if let next = challenge.statuette.next {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 12) {
                            Text(next.title)
                                .font(.title2.weight(.semibold))
                            Text(next.line)
                                .foregroundStyle(.secondary)
                                .padding(.bottom, 8)
                            if challenge.isQuiz {
                                quiz(next.quiz ?? [])
                            } else {
                                follow(next.instagram ?? "")
                            }
                        }
                        .padding(20)
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.huntBackground)
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { end(nil) } label: { Image(systemName: "xmark") }
                        .accessibilityLabel("Leave the challenge")
                        .disabled(sending)
                }
            }
            .toolbar(gold ? .hidden : .visible, for: .navigationBar)
        }
        .alert(challenge.alert ?? "", isPresented: Binding { challenge.alert != nil } set: { if !$0 { challenge.alert = nil } }) {}
    }

    /// Leaving while the route runs could still record the completion, so it waits.
    private var sending: Bool { challenge.step == .sending }

    private var gold: Bool {
        if case .gold = challenge.step { true } else { false }
    }

    private var title: String {
        guard let next = challenge.statuette.next else { return "" }
        return "\(next.tier.name) challenge · \(next.kind.rawValue)"
    }

    private func follow(_ account: String) -> some View {
        VStack(spacing: 12) {
            if challenge.step == .ready {
                Button { challenge.follow() } label: {
                    Label { Text("Follow @\(account)") } icon: { Image("instagram").resizable().frame(width: 20, height: 20) }
                        .cta()
                }
            } else {
                Text("Followed @\(account) on Instagram? Press Verify to get your points.")
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                sendButton(sending ? "Checking your follow…" : "Verify")
                Button { challenge.followAgain() } label: { Text("Open Instagram again").cta(raised: true) }
                    .disabled(sending)
            }
        }
    }

    private func quiz(_ questions: [QuizQuestion]) -> some View {
        VStack(alignment: .leading, spacing: 20) {
            ForEach(Array(questions.enumerated()), id: \.offset) { index, question in
                VStack(alignment: .leading, spacing: 8) {
                    Text("\(index + 1). \(question.question)")
                        .fontWeight(.semibold)
                    ForEach(Array(question.options.enumerated()), id: \.offset) { option, text in
                        let picked = challenge.answers[index] == option
                        Button { challenge.answers[index] = option } label: {
                            HStack {
                                Text(text)
                                Spacer()
                                Image(systemName: picked ? "checkmark.circle.fill" : "circle")
                                    .foregroundStyle(picked ? Color.huntPink : .secondary)
                            }
                            .padding(.horizontal, 16)
                            .frame(minHeight: 48)
                            .background(Color.huntRaised, in: RoundedRectangle(cornerRadius: 12))
                            .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(picked ? Color.huntPink : .white.opacity(0.08)))
                        }
                        .foregroundStyle(.primary)
                        .disabled(sending)
                        .accessibilityAddTraits(picked ? .isSelected : [])
                    }
                }
            }
            sendButton(sending ? "Checking your answers…" : "Send answers")
                .disabled(challenge.answers.contains(nil))
                .opacity(challenge.answers.contains(nil) ? 0.45 : 1)
        }
    }

    private func sendButton(_ label: String) -> some View {
        Button { Task { await challenge.send(store) } } label: {
            HStack(spacing: 8) {
                if sending { ProgressView().tint(Color.huntBackground) }
                Text(label)
            }
            .cta()
            .opacity(sending ? 0.45 : 1)
        }
        .disabled(sending)
    }
}

// Previews: a new account's Follow on Vega, then the Quiz; Orion's three-question Quiz.

@MainActor private func followQuizPreview(_ statuette: MyStatuette, _ step: FollowQuiz.Step = .ready) -> some View {
    let store = AttendeeStore.sample(onboarded: true)
    return FollowQuizChallenge(store: store, statuette: statuette, step: step) { _ in }
        .task { try? await store.listen(attendeeId: "sample-attendee") }
        .tint(.huntPink)
        .preferredColorScheme(.dark)
}

private let vegaFollow = MyStatuette(
    statuetteId: "S001", hintId: "h7k2q9", name: "Vega", brandId: "coca-cola", brandName: "Coca-Cola", tier: nil, completed: [],
    next: NextChallenge(
        tier: .bronze, kind: .follow, title: "Follow Coca-Cola on Instagram",
        line: "Follow the brand on Instagram, then come back and press Verify.", points: 100, instagram: "cocacola"
    ),
    position: nil, scans: 1
)

private let vegaQuiz = MyStatuette(
    statuetteId: "S001", hintId: "h7k2q9", name: "Vega", brandId: "coca-cola", brandName: "Coca-Cola", tier: .bronze, completed: [],
    next: NextChallenge(
        tier: .silver, kind: .quiz, title: "Coca-Cola quiz", line: "Answer two questions about the brand.", points: 250,
        quiz: [
            QuizQuestion(question: "In which year was Coca-Cola first served?", options: ["1886", "1923", "1955"]),
            QuizQuestion(question: "In which city was Coca-Cola invented?", options: ["New York", "Atlanta", "Chicago"]),
        ]
    ),
    position: Position(x: 31, y: 65), scans: 2
)

#Preview("Follow") { followQuizPreview(vegaFollow) }
#Preview("Follow, Verify next") { followQuizPreview(vegaFollow, .followed) }
#Preview("Quiz") { followQuizPreview(vegaQuiz) }
#Preview("Quiz, three questions") { followQuizPreview(.sampleOrion) }
