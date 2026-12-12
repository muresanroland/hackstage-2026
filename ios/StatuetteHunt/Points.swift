import SwiftUI

/// Statuettes claimed and the bonus points for reaching that many; the last is every statuette. As MILESTONES in web/contract/decide.ts.
let milestones = [(claimed: 5, bonus: 500), (claimed: 10, bonus: 1000), (claimed: 100, bonus: 2500)]

/// The first milestone above `claimed`, or the last once every one is reached.
func nextMilestone(_ claimed: Int) -> (claimed: Int, bonus: Int) {
    milestones.first { $0.claimed > claimed } ?? milestones[milestones.count - 1]
}

/// "x/y claimed" towards the next milestone, its bonus, and a bar. On the Points and Collection tabs.
struct MilestoneProgress: View {
    let claimed: Int

    var body: some View {
        let milestone = nextMilestone(claimed)
        VStack(spacing: 8) {
            HStack {
                Text("\(claimed)/\(milestone.claimed) claimed")
                Spacer()
                Text("+\(milestone.bonus.formatted()) points").foregroundStyle(.secondary)
            }
            ProgressView(value: Double(min(claimed, milestone.claimed)), total: Double(milestone.claimed))
                .tint(.primary)
        }
    }
}

extension Reward {
    /// The points still needed to afford it; 0 means it can be redeemed.
    func missing(_ balance: Int) -> Int { max(0, price - balance) }
}

struct PointsView: View {
    let store: AttendeeStore
    @State private var pass: Reward?

    var body: some View {
        Group {
            if let attendee = store.attendee {
                ScrollView {
                    VStack(alignment: .leading, spacing: 12) {
                        balanceCard(attendee)
                        Text("Rewards")
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(.secondary)
                            .padding(.top, 12)
                        ForEach(store.rewards) { reward in
                            rewardRow(reward, balance: attendee.balance)
                            Divider()
                        }
                    }
                    .padding([.horizontal, .bottom], 20)
                }
                .sheet(item: $pass) { PassView(reward: $0, nickname: attendee.nickname) }
            } else {
                ProgressView()
            }
        }
        .monospacedDigit()
        .navigationTitle("Points")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func balanceCard(_ attendee: Attendee) -> some View {
        VStack(spacing: 8) {
            Text("Your points").foregroundStyle(.secondary)
            Text(attendee.balance, format: .number)
                .font(.system(size: 56, weight: .semibold))
            MilestoneProgress(claimed: attendee.claimed)
        }
        .padding(16)
        .background(Color.huntPanel, in: RoundedRectangle(cornerRadius: 16))
    }

    private func rewardRow(_ reward: Reward, balance: Int) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(reward.name).fontWeight(.semibold)
                Text("\(reward.price.formatted()) points · from \(reward.offeredBy)")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            let missing = reward.missing(balance)
            if missing == 0 {
                Button { pass = reward } label: {
                    Text("Redeem")
                        .font(.footnote.weight(.semibold))
                        .padding(.horizontal, 12)
                        .frame(minHeight: 32)
                        .foregroundStyle(Color.huntBackground)
                        .background(Color.huntPink, in: RoundedRectangle(cornerRadius: 8))
                }
                .accessibilityLabel("Redeem \(reward.name)")
            } else {
                Text("\(missing.formatted()) more")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
        .frame(minHeight: 64)
    }
}

/// What the attendee shows to get a reward. Static: it takes no points and records nothing.
struct PassView: View {
    let reward: Reward
    let nickname: String
    @Environment(\.dismiss) private var dismiss

    /// Where to show the pass, as in the prototype, by the seeded reward ids.
    // ponytail: keyed by reward id because a reward has no such field; add one to the contract if rewards stop being the three seeded ones.
    private var instruction: String {
        switch reward.id {
        case "drink": "Show this at the bar"
        case "merch": "Show this at the merch stand"
        case "backstage": "Show this at the backstage gate"
        default: "Show this to the staff"
        }
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 16) {
                VStack(spacing: 12) {
                    Text(reward.name).font(.title2.weight(.semibold))
                    Text("from \(reward.offeredBy)")
                    Image(systemName: "qrcode")
                        .font(.system(size: 120))
                        .accessibilityHidden(true)
                    Text(instruction).fontWeight(.semibold)
                    Text("\(nickname) · Nibiru")
                        .font(.footnote)
                        .foregroundStyle(Color(white: 0.4))
                }
                .multilineTextAlignment(.center)
                .foregroundStyle(Color(white: 0.1))
                .padding(24)
                .frame(maxWidth: .infinity)
                .background(.white, in: RoundedRectangle(cornerRadius: 20))
                Text("No points are taken.").foregroundStyle(.secondary)
            }
            .padding(20)
            .frame(maxHeight: .infinity)
            .background(Color.huntBackground)
            .navigationTitle("Your pass")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Done") { dismiss() } }
        }
    }
}

#Preview("450 points") {
    let store = AttendeeStore.sample(onboarded: true)
    return NavigationStack { PointsView(store: store).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.huntBackground) }
        .task { try? await store.listen(attendeeId: "sample-attendee") }
        .preferredColorScheme(.dark)
}

#Preview("950 points") {
    let store = AttendeeStore.sample(onboarded: true, points: 950)
    return NavigationStack { PointsView(store: store).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.huntBackground) }
        .task { try? await store.listen(attendeeId: "sample-attendee") }
        .preferredColorScheme(.dark)
}

#Preview("Pass") {
    PassView(reward: Reward(id: "merch", name: "Festival merch", price: 800, brandId: "coca-cola", offeredBy: "Coca-Cola"), nickname: "nova")
        .tint(.huntPink)
        .preferredColorScheme(.dark)
}
