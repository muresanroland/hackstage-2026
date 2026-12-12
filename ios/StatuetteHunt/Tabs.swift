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
    @State private var tab = HuntTab.map

    var body: some View {
        Text(tab.rawValue)
            .font(.largeTitle.bold())
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .safeAreaInset(edge: .bottom, spacing: 0) { bar }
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
        .padding(.horizontal, 10)
        .background(Color.huntPanel)
        // Like the system tab bar, the labels stop growing before they no longer fit five across.
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }

    private func tabButton(_ item: HuntTab) -> some View {
        Button { tab = item } label: {
            VStack(spacing: 2) {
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

    /// Raised above the bar. It has no action yet: the scan ticket opens the NFC session from here.
    private var scanButton: some View {
        Button {} label: {
            VStack(spacing: 2) {
                Text("NFC")
                    .font(.footnote.weight(.heavy))
                    .foregroundStyle(Color.huntBackground)
                    .frame(width: 58, height: 58)
                    .background(Color.huntPink, in: Circle())
                    .overlay(Circle().stroke(Color.huntBackground, lineWidth: 5).padding(-2.5))
                Text("Scan")
                    .font(.caption2.bold())
                    .foregroundStyle(Color.huntPink)
            }
            .frame(maxWidth: .infinity)
            .padding(.top, -26)
        }
        .accessibilityLabel("Scan a statuette")
    }
}
