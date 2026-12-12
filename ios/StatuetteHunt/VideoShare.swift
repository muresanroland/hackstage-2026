import AVKit
import SwiftUI

/// The Video share challenge, from the selfie to the Gold screen. Nothing is recorded until Verify succeeds,
/// so leaving halfway records nothing.
@MainActor @Observable
final class VideoShare {
    enum Step: Equatable {
        case selfie
        /// The video plays. `shared` is the network whose button was pressed, nil before a press.
        case video(shared: Network?)
        /// Verify was pressed: POST /api/verify-share is running.
        case verifying(Network)
        case gold(Completion)
    }

    let statuette: MyStatuette
    private(set) var step: Step
    var alert: String?

    init(statuette: MyStatuette, step: Step = .selfie) {
        self.statuette = statuette
        self.step = step
    }

    /// The challenge's bundled video, without .mp4.
    var video: String? { statuette.next?.video }

    /// The selfie is not kept: it is never stored or sent, and the bundled video plays at once.
    func selfieTaken() {
        step = .video(shared: nil)
    }

    /// Instagram: the video's bytes go on the pasteboard and Instagram's story composer opens (docs/research/share-handoff.md).
    /// TikTok opens nothing. Either way the screen asks for Verify at once, since nothing tells the app the story was posted.
    func share(_ network: Network) {
        if network == .instagram {
            guard let url = URL(string: "instagram-stories://share?source_application=\(Config.metaAppId)"),
                  UIApplication.shared.canOpenURL(url)
            else {
                alert = "Instagram is not installed"
                return
            }
            guard let file = video.flatMap({ Bundle.main.url(forResource: $0, withExtension: "mp4") }),
                  let data = try? Data(contentsOf: file)
            else {
                alert = "This video is not in the app"
                return
            }
            UIPasteboard.general.setItems(
                [["com.instagram.sharedSticker.backgroundVideo": data]],
                options: [.expirationDate: Date.now.addingTimeInterval(300), .localOnly: true]
            )
            UIApplication.shared.open(url)
        }
        step = .video(shared: network)
    }

    func shareAgain() {
        step = .video(shared: nil)
    }

    /// Posts the share, then shows the Gold screen. The leaderboard positions are extras: without them the screen leaves the row out.
    func verify(_ store: AttendeeStore) async {
        guard case .video(let network?) = step else { return }
        step = .verifying(network)
        let rankBefore = try? await store.fetchLeaderboard(store.attendee?.pointsEarned ?? 0).rank
        do {
            let answer = try await store.verifyShare(statuette.statuetteId, network)
            let rankAfter = try? await store.fetchLeaderboard(answer.pointsEarned).rank
            step = .gold(Completion(answer: answer, tierBefore: statuette.tier, rankBefore: rankBefore, rankAfter: rankAfter))
        } catch {
            step = .video(shared: network)
            alert = "Could not verify your share. Check your connection and try again."
        }
    }
}

/// What the Gold screen shows: the verify-share answer and what the attendee had before Verify.
struct Completion: Equatable {
    var answer: VerifyShareAnswer
    var tierBefore: Tier?
    var rankBefore: Int?
    var rankAfter: Int?

    /// A second press added nothing, so the balance did not move.
    var balanceBefore: Int {
        answer.alreadyCompleted ? answer.balance : answer.balance - answer.pointsAdded - answer.milestoneBonus
    }

    /// The rewards the attendee could not afford before and can now.
    func nowAffordable(_ rewards: [Reward]) -> [Reward] {
        rewards.filter { $0.missing(balanceBefore) > 0 && $0.missing(answer.balance) == 0 }
    }
}

extension Network {
    var name: String {
        switch self {
        case .instagram: "Instagram"
        case .tiktok: "TikTok"
        }
    }
}

/// The challenge over the whole screen, so the tab bar is hidden. `end` gets the statuette as it now is after Done,
/// or nil when the attendee leaves halfway.
struct VideoShareChallenge: View {
    let store: AttendeeStore
    let end: (MyStatuette?) -> Void
    @State private var challenge: VideoShare

    init(store: AttendeeStore, statuette: MyStatuette, step: VideoShare.Step = .selfie, end: @escaping (MyStatuette?) -> Void) {
        self.store = store
        self.end = end
        _challenge = State(initialValue: VideoShare(statuette: statuette, step: step))
    }

    var body: some View {
        NavigationStack {
            Group {
                switch challenge.step {
                case .selfie: SelfieStep { challenge.selfieTaken() }
                case .video(let shared): videoStep(shared: shared)
                case .verifying(let network): videoStep(shared: network)
                case .gold(let completion): gold(completion)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.huntBackground)
            .navigationTitle(title ?? "")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { end(nil) } label: { Image(systemName: "xmark") }
                        .accessibilityLabel("Leave the challenge")
                        .disabled(verifying)
                }
            }
            .toolbar(title == nil ? .hidden : .visible, for: .navigationBar)
        }
        .alert(challenge.alert ?? "", isPresented: Binding { challenge.alert != nil } set: { if !$0 { challenge.alert = nil } }) {}
    }

    /// Leaving while Verify runs could still record the completion, so it waits.
    private var verifying: Bool {
        if case .verifying = challenge.step { true } else { false }
    }

    /// nil on the Gold screen, which has no bar.
    private var title: String? {
        switch challenge.step {
        case .selfie: "\(challenge.statuette.next?.tier.name ?? "") challenge · Video share"
        case .video, .verifying: "Your video"
        case .gold: nil
        }
    }

    private func videoStep(shared: Network?) -> some View {
        VStack(spacing: 12) {
            BundledVideo(challenge.video)
                .frame(maxHeight: .infinity)
                .padding(.bottom, 4)
            if let shared {
                Text("Shared to \(shared.name)? Press Verify to get your points.")
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                Button { Task { await challenge.verify(store) } } label: {
                    HStack(spacing: 8) {
                        if verifying {
                            ProgressView().tint(Color.huntBackground)
                            Text("Checking your share…")
                        } else {
                            Text("Verify")
                        }
                    }
                    .cta()
                    .opacity(verifying ? 0.45 : 1)
                }
                .disabled(verifying)
                Button { challenge.shareAgain() } label: { Text("Share again").cta(raised: true) }
                    .disabled(verifying)
            } else {
                Button { challenge.share(.instagram) } label: {
                    Label { Text("Share to Instagram") } icon: { Image("instagram").resizable().frame(width: 20, height: 20) }
                        .cta()
                }
                Button { challenge.share(.tiktok) } label: {
                    Label { Text("Share to TikTok") } icon: { Image("tiktok").resizable().frame(width: 20, height: 20) }
                        .cta(raised: true)
                }
            }
        }
        .padding(.horizontal, 20)
        .padding(.bottom, 16)
    }

    private func gold(_ completion: Completion) -> some View {
        GoldScreen(
            completion: completion,
            video: challenge.video,
            claimed: store.attendee?.claimed ?? 0,
            rewards: store.rewards
        ) { end(completion.answer.statuette) }
    }
}

/// The front camera with the prototype's shutter. The picture taken is dropped at once: the selfie is never stored or sent.
private struct SelfieStep: View {
    let taken: () -> Void
    @State private var picker = UIImagePickerController()
    private let hasCamera = UIImagePickerController.isSourceTypeAvailable(.camera)

    var body: some View {
        VStack(spacing: 0) {
            ZStack(alignment: .bottom) {
                if hasCamera {
                    SelfieCamera(picker: picker, taken: taken)
                } else {
                    Text("No camera on this device")
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
                Ellipse()
                    .strokeBorder(.white.opacity(0.5), style: StrokeStyle(lineWidth: 2, dash: [6]))
                    .frame(width: 200, height: 260)
                    .frame(maxHeight: .infinity)
                    .accessibilityHidden(true)
                Text("Take a selfie")
                    .fontWeight(.semibold)
                    .padding(.bottom, 16)
            }
            .background(Color.huntPanel)
            .clipShape(RoundedRectangle(cornerRadius: 24))
            .overlay(RoundedRectangle(cornerRadius: 24).strokeBorder(.white.opacity(0.08)))
            .padding(.horizontal, 16)
            Button { picker.takePicture() } label: {
                Circle()
                    .fill(.white)
                    .frame(width: 76, height: 76)
                    .padding(4)
                    .overlay(Circle().stroke(.white, lineWidth: 4))
            }
            .disabled(!hasCamera)
            .accessibilityLabel("Take the selfie")
            .padding(.top, 20)
            .padding(.bottom, 24)
        }
    }
}

/// The system camera, front-facing and without its own controls: the shutter calls `takePicture`.
private struct SelfieCamera: UIViewControllerRepresentable {
    let picker: UIImagePickerController
    let taken: () -> Void

    func makeUIViewController(context: Context) -> UIImagePickerController {
        picker.sourceType = .camera
        picker.cameraDevice = .front
        picker.showsCameraControls = false
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ picker: UIImagePickerController, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator(taken: taken) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let taken: () -> Void

        init(taken: @escaping () -> Void) { self.taken = taken }

        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            taken()
        }
    }
}

/// A bundled video, `<name>.mp4`, in a 9:16 frame. It plays once as soon as it shows, with sound even when the silent switch is on; the player's controls replay it.
struct BundledVideo: View {
    @State private var player: AVPlayer?

    init(_ name: String?) {
        _player = State(initialValue: name.flatMap { Bundle.main.url(forResource: $0, withExtension: "mp4") }.map { AVPlayer(url: $0) })
    }

    var body: some View {
        Group {
            if let player {
                VideoPlayer(player: player)
                    .onAppear {
                        // Sound even with the silent switch on (the stage iPhone); if this fails the video plays as before.
                        try? AVAudioSession.sharedInstance().setCategory(.playback)
                        player.play()
                    }
                    .onDisappear { player.pause() }
            } else {
                Color.huntRaised.overlay { Text("This video is not in the app").foregroundStyle(.secondary) }
            }
        }
        .aspectRatio(9 / 16, contentMode: .fit)
        .clipShape(RoundedRectangle(cornerRadius: 20))
        .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(.white.opacity(0.08)))
    }
}

/// Watch video: the video again, on its own page.
struct VideoPage: View {
    let video: String

    var body: some View {
        BundledVideo(video)
            .padding(20)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.huntBackground)
            .navigationTitle("Your video")
            .navigationBarTitleDisplayMode(.inline)
    }
}

/// The astronaut turns to the new tier's colour, the points count up from the old balance, then the numbers that moved.
struct GoldScreen: View {
    let completion: Completion
    let video: String?
    /// Statuettes claimed, for the next milestone.
    let claimed: Int
    let rewards: [Reward]
    let done: () -> Void
    @State private var shown = false

    var body: some View {
        let answer = completion.answer
        let milestone = nextMilestone(claimed)
        VStack(spacing: 8) {
            Astronaut(color: completion.tierBefore?.color ?? .huntUnclaimed)
                .overlay { Astronaut(color: answer.tier.color).opacity(shown ? 1 : 0) }
                .frame(width: 152, height: 152)
                .animation(.easeInOut(duration: 0.8).delay(0.2), value: shown)
            Text(answer.tier == .bronze ? "Claimed" : answer.tier.name)
                .font(.largeTitle.weight(.semibold))
            Text("\(answer.statuette.name) · \(answer.statuette.brandName)")
                .foregroundStyle(.secondary)
            Text("+\(answer.pointsAdded)")
                .font(.system(size: 56, weight: .semibold))
                .padding(.top, 8)
                .opacity(shown ? 1 : 0)
                .offset(y: shown ? 0 : 8)
                .animation(.easeOut(duration: 0.4).delay(0.9), value: shown)
            HStack(spacing: 4) {
                Text("Your points:")
                CountingText(value: Double(shown ? answer.balance : completion.balanceBefore))
                    .fontWeight(.semibold)
                    .animation(.easeOut(duration: 1.2).delay(1.1), value: shown)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Your points: \(answer.balance)")
            VStack(spacing: 12) {
                if answer.milestoneBonus > 0 {
                    row("Milestone reached", "+\(answer.milestoneBonus.formatted()) points")
                }
                if let after = completion.rankAfter {
                    let before = completion.rankBefore.flatMap { $0 == after ? nil : "#\($0.formatted()) → " } ?? ""
                    row("Leaderboard", before + "#\(after.formatted())")
                }
                row("Next milestone", "\(claimed)/\(milestone.claimed) claimed")
                ForEach(completion.nowAffordable(rewards)) { reward in
                    row("You can now redeem", reward.name)
                }
            }
            .card()
            .padding(.top, 16)
            Spacer(minLength: 16)
            if let video {
                NavigationLink { VideoPage(video: video) } label: { Text("Watch video").cta(raised: true) }
            }
            Button(action: done) { Text("Done").cta() }
        }
        .monospacedDigit()
        .padding(.horizontal, 20)
        .padding(.top, 24)
        .padding(.bottom, 16)
        .onAppear { shown = true }
    }

    private func row(_ label: String, _ value: String) -> some View {
        HStack {
            Text(label).foregroundStyle(.secondary)
            Spacer()
            Text(value).fontWeight(.semibold)
        }
    }
}

/// A whole number that counts through every value between the old and the new one when animated.
private struct CountingText: View, Animatable {
    var value: Double
    var animatableData: Double {
        get { value }
        set { value = newValue }
    }

    var body: some View {
        Text(Int(value.rounded()), format: .number)
    }
}

extension VerifyShareAnswer {
    /// The answer in contract/samples/verify-share.json, for previews; a test checks they are the same.
    static let sample = VerifyShareAnswer(
        tier: .gold, pointsAdded: 500, milestoneBonus: 0, balance: 950, pointsEarned: 950,
        statuette: MyStatuette(
            statuetteId: "S001", hintId: "h7k2q9", name: "Vega", brandId: "coca-cola", brandName: "Coca-Cola", tier: .gold,
            completed: [
                CompletedChallenge(tier: .bronze, kind: .photo, title: "Photo with the astronaut", at: Date(timeIntervalSince1970: 1_797_084_300)),
                CompletedChallenge(tier: .silver, kind: .quiz, title: "Coca-Cola quiz", at: Date(timeIntervalSince1970: 1_797_088_800)),
                CompletedChallenge(
                    tier: .gold, kind: .videoShare, title: "Your video with the astronaut", video: "coca-cola-nibiru",
                    at: Date(timeIntervalSince1970: 1_797_103_800)
                ),
            ],
            next: nil, position: Position(x: 31, y: 65), scans: 3
        ),
        alreadyCompleted: false
    )
}

// Previews: Vega, the stage statuette, before its gold Video share (the sample answer's statuette one step back).

private let vega: MyStatuette = {
    var statuette = VerifyShareAnswer.sample.statuette
    statuette.tier = .silver
    statuette.completed.removeLast()
    statuette.next = NextChallenge(
        tier: .gold, kind: .videoShare, title: "Your video with the astronaut",
        line: "Take a selfie, get your video with the astronaut, and share it.", points: 500, video: "coca-cola-nibiru"
    )
    return statuette
}()

@MainActor private func challengePreview(_ step: VideoShare.Step) -> some View {
    let store = AttendeeStore.sample(onboarded: true)
    return VideoShareChallenge(store: store, statuette: vega, step: step) { _ in }
        .task { try? await store.listen(attendeeId: "sample-attendee") }
        .tint(.huntPink)
        .preferredColorScheme(.dark)
}

#Preview("Video, before a share") { challengePreview(.video(shared: nil)) }
#Preview("Video, shared to Instagram") { challengePreview(.video(shared: .instagram)) }
#Preview("Verify running") { challengePreview(.verifying(.instagram)) }
#Preview("Gold screen") {
    challengePreview(.gold(Completion(answer: .sample, tierBefore: .silver, rankBefore: 2150, rankAfter: 1300)))
}
#Preview("Selfie") { challengePreview(.selfie) }
