import SwiftUI

/// The statuette screen: the astronaut in the attendee's tier, the next challenge or "Challenge completed",
/// then the completed challenges. Start shows only when the screen was reached by a scan.
struct StatuetteScreen: View {
    let statuette: MyStatuette
    /// Start's action; nil when the screen was not reached by a scan.
    let start: (() -> Void)?

    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                hero
                if let next = statuette.next {
                    challenge(next)
                } else {
                    Label("Challenge completed", systemImage: "checkmark")
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity)
                        .card()
                }
                if !statuette.completed.isEmpty {
                    completed
                }
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 24)
        }
        .background(Color.huntBackground)
        .navigationTitle(statuette.name)
        .navigationBarTitleDisplayMode(.inline)
    }

    private var hero: some View {
        VStack(spacing: 4) {
            Astronaut(color: statuette.tier?.color ?? .huntUnclaimed)
                .frame(width: 104, height: 104)
                .overlay(alignment: .bottomTrailing) { badge }
            Text(statuette.name)
                .font(.title2.weight(.semibold))
                .padding(.top, 8)
            Text("by \(statuette.brandName)")
                .foregroundStyle(.secondary)
            if let tier = statuette.tier {
                HStack(spacing: 8) {
                    Text("Your tier")
                    TierTrack(tier: tier)
                    Text(tier.name)
                }
                .font(.footnote)
                .foregroundStyle(.secondary)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Your tier: \(tier.name)")
            } else {
                Text("Not claimed yet")
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 8)
    }

    /// The brand's logo, or its name until the logo is in the app.
    @ViewBuilder private var badge: some View {
        if let logo = UIImage(named: statuette.brandId ?? "nibiru") {
            Image(uiImage: logo)
                .resizable()
                .scaledToFit()
                .frame(width: 38, height: 38)
                .clipShape(Circle())
                .overlay(Circle().stroke(Color.huntBackground, lineWidth: 2))
                .offset(x: 6)
                .accessibilityLabel(statuette.brandName)
        } else {
            Text(statuette.brandName)
                .font(.caption2.weight(.semibold))
                .lineLimit(1)
                .padding(.horizontal, 8)
                .padding(.vertical, 4)
                .background(Color.huntRaised, in: Capsule())
                .overlay(Capsule().stroke(Color.huntBackground, lineWidth: 2))
                .fixedSize()
                .offset(x: 24)
                .accessibilityHidden(true)
        }
    }

    private func challenge(_ next: NextChallenge) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("\(next.tier.name) challenge")
                    .fontWeight(.semibold)
                Spacer()
                Text("+\(next.points) points")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            Text(next.kind.rawValue)
                .font(.title3.weight(.semibold))
            Text(next.line)
                .foregroundStyle(.secondary)
            if let start {
                Button(action: start) { Text("Start").cta() }
            } else {
                Text("Scan the statuette to start")
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity)
                    .padding(12)
                    .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(.white.opacity(0.16), style: StrokeStyle(lineWidth: 1, dash: [4])))
            }
        }
        .card()
    }

    private var completed: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Completed")
                .font(.footnote.weight(.medium))
                .foregroundStyle(.secondary)
                .padding(.top, 12)
            ForEach(statuette.completed.sorted { $0.at > $1.at }, id: \.tier) { done in
                HStack(spacing: 12) {
                    TierTrack(tier: done.tier)
                    VStack(alignment: .leading) {
                        Text(done.title)
                        Text("\(done.tier.name) · \(done.at.formatted(.dateTime.weekday().hour().minute()))")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                    Spacer()
                    if done.kind == .videoShare, let video = done.video {
                        NavigationLink { VideoPage(video: video) } label: {
                            Text("Watch video")
                                .font(.footnote.weight(.semibold))
                                .padding(.horizontal, 12)
                                .frame(height: 32)
                                .background(Color.huntRaised, in: RoundedRectangle(cornerRadius: 8))
                        }
                        .foregroundStyle(.primary)
                    } else {
                        Image(systemName: "checkmark")
                            .foregroundStyle(.secondary)
                    }
                }
                .frame(minHeight: 64)
                .overlay(alignment: .bottom) { Divider() }
            }
        }
    }
}

/// The tier track: three dots, filled up to the tier.
struct TierTrack: View {
    let tier: Tier

    var body: some View {
        let reached = Tier.allCases.prefix { $0 != tier } + [tier]
        HStack(spacing: 4) {
            ForEach(Tier.allCases, id: \.self) { step in
                if reached.contains(step) {
                    Circle().fill(step.color).frame(width: 8, height: 8)
                } else {
                    Circle().strokeBorder(.secondary.opacity(0.5), lineWidth: 1.5).frame(width: 8, height: 8)
                }
            }
        }
        .accessibilityHidden(true)
    }
}

/// The astronaut of the screens prototype: a cast-metal figure in one colour, drawn in a 64 by 64 box.
struct Astronaut: View {
    let color: Color

    var body: some View {
        Canvas { context, size in
            context.scaleBy(x: size.width / 64, y: size.height / 64)
            var cast = Path()
            for (x, y, width, height, radius) in [(11.0, 31.0, 9.0, 17.0, 4.5), (44, 31, 9, 17, 4.5), (22, 48, 8, 12, 3.5), (34, 48, 8, 12, 3.5), (19, 29, 26, 23, 9)] {
                cast.addRoundedRect(in: CGRect(x: x, y: y, width: width, height: height), cornerSize: CGSize(width: radius, height: radius))
            }
            cast.addEllipse(in: CGRect(x: 18, y: 5, width: 28, height: 28))
            context.fill(Path(ellipseIn: CGRect(x: 15, y: 58.5, width: 34, height: 5)), with: .color(color.opacity(0.35)))
            context.fill(cast, with: .color(color))
            context.fill(cast, with: .linearGradient(
                Gradient(stops: [
                    .init(color: .white.opacity(0.4), location: 0),
                    .init(color: .white.opacity(0), location: 0.45),
                    .init(color: .black.opacity(0.4), location: 1),
                ]),
                startPoint: CGPoint(x: 10, y: 4),
                endPoint: CGPoint(x: 54, y: 62)
            ))
            context.fill(Path(ellipseIn: CGRect(x: 22.5, y: 12.5, width: 19, height: 15)), with: .color(.huntBackground.opacity(0.8)))
            context.fill(Path(ellipseIn: CGRect(x: 25.5, y: 15.7, width: 6, height: 3.6)), with: .color(.white.opacity(0.5)))
        }
        .accessibilityHidden(true)
    }
}

extension Tier {
    var name: String { rawValue.capitalized }

    var color: Color {
        switch self {
        case .bronze: Color(red: 0.75, green: 0.48, blue: 0.27)
        case .silver: Color(red: 0.76, green: 0.79, blue: 0.82)
        case .gold: Color(red: 0.90, green: 0.74, blue: 0.29)
        }
    }
}

extension Color {
    /// The astronaut before the claim.
    static let huntUnclaimed = Color(red: 0.44, green: 0.42, blue: 0.47)
    /// Raised surfaces: secondary buttons and badges.
    static let huntRaised = Color(red: 0.13, green: 0.13, blue: 0.15)
}

extension View {
    /// A panel card of the screens prototype.
    func card() -> some View {
        padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.huntPanel, in: RoundedRectangle(cornerRadius: 16))
            .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(.white.opacity(0.08)))
    }

    /// A full-width button label of the screens prototype: pink, or raised for the second choice.
    func cta(raised: Bool = false) -> some View {
        font(.headline)
            .frame(maxWidth: .infinity, minHeight: 52)
            .foregroundStyle(raised ? Color.primary : Color.huntBackground)
            .background(raised ? Color.huntRaised : Color.huntPink, in: RoundedRectangle(cornerRadius: 12))
            .overlay {
                if raised { RoundedRectangle(cornerRadius: 12).strokeBorder(.white.opacity(0.08)) }
            }
    }
}

// Sample data for the previews: Vega is the stage statuette, held at silver with its gold Video share next.

private let vega = MyStatuette(
    statuetteId: "S001", hintId: "h7k2q9", name: "Vega", brandId: "coca-cola", brandName: "Coca-Cola", tier: .silver,
    completed: [
        CompletedChallenge(tier: .bronze, kind: .photo, title: "Photo with the astronaut", at: .now.addingTimeInterval(-7200)),
        CompletedChallenge(tier: .silver, kind: .quiz, title: "Coca-Cola quiz", at: .now.addingTimeInterval(-3600)),
    ],
    next: NextChallenge(
        tier: .gold, kind: .videoShare, title: "Your video with the astronaut",
        line: "Take a selfie, get your video with the astronaut, and share it.", points: 500, video: "coca-cola-nibiru"
    ),
    position: Position(x: 31, y: 65), scans: 3
)

private var vegaAtGold: MyStatuette {
    var statuette = vega
    statuette.tier = .gold
    statuette.completed.append(CompletedChallenge(
        tier: .gold, kind: .videoShare, title: "Your video with the astronaut", video: "coca-cola-nibiru", at: .now
    ))
    statuette.next = nil
    return statuette
}

private let unclaimed = MyStatuette(
    statuetteId: "S002", hintId: "h3m8x1", name: "Orion", brandId: "coca-cola", brandName: "Coca-Cola", tier: nil,
    completed: [],
    next: NextChallenge(tier: .bronze, kind: .photo, title: "Photo with the astronaut", line: "Take a photo with the astronaut.", points: 100),
    position: nil, scans: 1
)

#Preview("Scanned, a challenge to start") { NavigationStack { StatuetteScreen(statuette: vega, start: {}) }.preferredColorScheme(.dark) }
#Preview("Challenge completed") { NavigationStack { StatuetteScreen(statuette: vegaAtGold, start: {}) }.preferredColorScheme(.dark) }
#Preview("Reached without a scan") { NavigationStack { StatuetteScreen(statuette: vega, start: nil) }.preferredColorScheme(.dark) }
#Preview("Before the claim") { NavigationStack { StatuetteScreen(statuette: unclaimed, start: {}) }.preferredColorScheme(.dark) }
