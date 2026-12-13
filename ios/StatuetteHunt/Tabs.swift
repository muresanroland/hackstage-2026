import SwiftUI

enum HuntTab: String {
    case map = "Map"
    case collection = "Collection"
    case leaderboard = "Leaderboard"
    case points = "Points"

    var symbol: String {
        switch self {
        case .map: "map"
        case .collection: "square.grid.2x2"
        case .leaderboard: "trophy"
        case .points: "star"
        }
    }
}

struct TabsView: View {
    let store: AttendeeStore
    @State private var tab = HuntTab.map
    /// The statuette screen opened by the last scan.
    @State private var scanned: MyStatuette?
    /// The statuette whose challenge is running, over the whole screen.
    @State private var challenge: MyStatuette?
    @State private var alert: String?

    var body: some View {
        // The bar sits below the stack, not in a safe area inset: a NavigationStack does not pass that inset on,
        // so the ends of scrolling screens would stay hidden behind the bar.
        VStack(spacing: 0) {
            NavigationStack {
                Group {
                    switch tab {
                    case .map: MapTab(hints: store.hints, statuettes: store.statuettes)
                    case .collection: CollectionTab(store: store)
                    case .leaderboard: LeaderboardView(store: store)
                    case .points: PointsView(store: store)
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color.huntBackground)
                .navigationDestination(item: $scanned) { statuette in
                    StatuetteScreen(statuette: statuette, start: { challenge = statuette })
                }
            }
            bar
        }
        .alert(alert ?? "", isPresented: Binding { alert != nil } set: { if !$0 { alert = nil } }) {}
        .fullScreenCover(item: $challenge) { statuette in
            // Done shows the statuette screen as it now is. Leaving halfway records nothing and a new scan
            // is needed to start again, so the statuette screen closes too.
            let end = { (now: MyStatuette?) in
                scanned = now
                challenge = nil
            }
            if statuette.next?.kind == .videoShare {
                VideoShareChallenge(store: store, statuette: statuette, end: end)
            } else {
                FollowQuizChallenge(store: store, statuette: statuette, end: end)
            }
        }
    }

    private var bar: some View {
        HStack(alignment: .bottom, spacing: 0) {
            tabButton(.map)
            tabButton(.collection)
            scanButton
            tabButton(.leaderboard)
            tabButton(.points)
        }
        .padding(.top, 8)
        .padding(.horizontal, 8)
        .background(Color.huntPanel)
        // Like the system tab bar, the labels stop growing before they no longer fit five across.
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }

    private func tabButton(_ item: HuntTab) -> some View {
        Button {
            tab = item
            scanned = nil
        } label: {
            VStack(spacing: 4) {
                Image(systemName: item.symbol)
                    .symbolVariant(tab == item ? .fill : .none)
                    .font(.title3)
                Text(item.rawValue)
                    .font(.caption2)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
            }
            .frame(maxWidth: .infinity)
            .foregroundStyle(tab == item ? Color.huntPink : .secondary)
        }
        .accessibilityAddTraits(tab == item ? .isSelected : [])
    }

    /// Raised above the bar. Opens the NFC sheet over whatever tab is open; a cancelled or failed read just closes it.
    private var scanButton: some View {
        Button {
            Task {
                do {
                    if let statuette = try await scanStatuette(store) { scanned = statuette }
                } catch RouteError.unknownStatuette {
                    alert = "This is not a festival statuette"
                } catch {
                    alert = "Could not scan. Check your connection and try again."
                }
            }
        } label: {
            VStack(spacing: 4) {
                StatuetteSilhouette()
                    .fill(Color.huntBackground)
                    .frame(width: 26, height: 34)
                    .frame(width: 56, height: 56)
                    .background(Color.huntPink, in: Circle())
                    .overlay(Circle().stroke(Color.huntBackground, lineWidth: 4).padding(-2))
                Text("Scan")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(Color.huntPink)
            }
            .frame(maxWidth: .infinity)
            .padding(.top, -24)
        }
        .accessibilityLabel("Scan a statuette")
    }
}

/// The festival's astronaut statuette standing on its base, visor cut out. Drawn on a 24 × 32 grid, scaled to fit.
struct StatuetteSilhouette: Shape {
    func path(in rect: CGRect) -> Path {
        var figure = Path()
        figure.addEllipse(in: CGRect(x: 5, y: 0, width: 14, height: 13))                                     // helmet
        figure.addRoundedRect(in: CGRect(x: 6, y: 11, width: 12, height: 11), cornerSize: CGSize(width: 3, height: 3)) // suit
        figure.addRoundedRect(in: CGRect(x: 2.5, y: 12.5, width: 5, height: 9), cornerSize: CGSize(width: 2.5, height: 2.5))  // arms
        figure.addRoundedRect(in: CGRect(x: 16.5, y: 12.5, width: 5, height: 9), cornerSize: CGSize(width: 2.5, height: 2.5))
        figure.addRoundedRect(in: CGRect(x: 7, y: 20, width: 4.5, height: 9), cornerSize: CGSize(width: 1.5, height: 1.5))    // legs
        figure.addRoundedRect(in: CGRect(x: 12.5, y: 20, width: 4.5, height: 9), cornerSize: CGSize(width: 1.5, height: 1.5))
        figure.addRoundedRect(in: CGRect(x: 2, y: 28.5, width: 20, height: 3.5), cornerSize: CGSize(width: 1.5, height: 1.5)) // base
        let visor = Path(roundedRect: CGRect(x: 8, y: 3.5, width: 8, height: 5.5), cornerRadius: 2.75)
        let scale = min(rect.width / 24, rect.height / 32)
        let offset = CGAffineTransform(translationX: rect.midX - 12 * scale, y: rect.midY - 16 * scale)
        return figure.subtracting(visor).applying(CGAffineTransform(scaleX: scale, y: scale).concatenating(offset))
    }
}
