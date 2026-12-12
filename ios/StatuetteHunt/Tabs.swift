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
    @State private var alert: String?

    var body: some View {
        // The bar sits below the stack, not in a safe area inset: a NavigationStack does not pass that inset on,
        // so the ends of scrolling screens would stay hidden behind the bar.
        VStack(spacing: 0) {
            NavigationStack {
                Group {
                    switch tab {
                    case .map: MapTab(hints: store.hints, statuettes: store.statuettes)
                    case .leaderboard: LeaderboardView(store: store)
                    case .points: PointsView(store: store)
                    default: Text(tab.rawValue).font(.largeTitle.weight(.semibold))
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color.huntBackground)
                .navigationDestination(item: $scanned) { StatuetteScreen(statuette: $0, scanned: true) }
            }
            bar
        }
        .alert(alert ?? "", isPresented: Binding { alert != nil } set: { if !$0 { alert = nil } }) {}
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
                Text("NFC")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(Color.huntBackground)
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
