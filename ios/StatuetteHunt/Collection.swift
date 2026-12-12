import SwiftUI

/// The Collection tab: the milestone progress, the claimed statuettes, then how many are still out there.
/// A row opens the statuette screen without Start.
struct CollectionTab: View {
    let store: AttendeeStore
    @State private var opened: MyStatuette?

    var body: some View {
        let claimed = claimedStatuettes(store.statuettes)
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                MilestoneProgress(claimed: claimed.count).card()
                VStack(spacing: 0) {
                    ForEach(claimed) { statuette in
                        if let tier = statuette.tier {
                            Button { opened = statuette } label: { row(statuette, tier: tier) }
                                .foregroundStyle(.primary)
                            Divider()
                        }
                    }
                }
                Text("\(unclaimedHints(store.hints, statuettes: store.statuettes).count) more are out there. The circles on the map show roughly where.")
                    .foregroundStyle(.secondary)
                    .padding(.top, 8)
            }
            .padding([.horizontal, .bottom], 20)
        }
        .monospacedDigit()
        .navigationTitle("Collection")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(item: $opened) { StatuetteScreen(statuette: $0, start: nil) }
    }

    /// The astronaut in the tier colour, the name with a pink dot when a challenge is available, the brand, the tier.
    private func row(_ statuette: MyStatuette, tier: Tier) -> some View {
        HStack(spacing: 12) {
            Astronaut(color: tier.color).frame(width: 44, height: 44)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 8) {
                    Text(statuette.name).fontWeight(.semibold)
                    if statuette.next != nil {
                        Circle()
                            .fill(Color.huntPink)
                            .frame(width: 8, height: 8)
                            .accessibilityLabel("challenge available")
                    }
                }
                Text(statuette.brandName)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            HStack(spacing: 8) {
                TierTrack(tier: tier)
                Text(tier.name)
            }
            .font(.footnote)
            .foregroundStyle(.secondary)
        }
        .frame(minHeight: 64)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

#Preview("Vega and Orion") {
    let store = AttendeeStore.sample(onboarded: true)
    return NavigationStack { CollectionTab(store: store).background(Color.huntBackground) }
        .task { try? await store.listen(attendeeId: "sample-attendee") }
        .tint(.huntPink)
        .preferredColorScheme(.dark)
}
