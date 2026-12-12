import SwiftUI

struct LeaderboardRow: Equatable {
    var rank: Int
    var entry: LeaderboardEntry
}

/// The top 20, ranked by points earned (equal points share a rank), then `me` when not among them.
func leaderboardRows(_ board: Leaderboard, me: LeaderboardEntry) -> [LeaderboardRow] {
    let top = board.top.map { entry in
        LeaderboardRow(rank: board.top.filter { $0.pointsEarned > entry.pointsEarned }.count + 1, entry: entry)
    }
    return board.top.contains { $0.id == me.id } ? top : top + [LeaderboardRow(rank: board.rank, entry: me)]
}

struct LeaderboardView: View {
    let store: AttendeeStore
    @State private var failed = false

    var body: some View {
        ScrollView {
            content.padding(.horizontal, 20)
        }
        .refreshable { await load() }
        .navigationTitle("Leaderboard")
        .navigationBarTitleDisplayMode(.inline)
        // Fetched, not listened to: again on every visit and whenever the attendee's points earned change.
        .task(id: store.attendee?.pointsEarned) { await load() }
    }

    @ViewBuilder private var content: some View {
        if let board = store.leaderboard, let attendee = store.attendee, let attendeeId = store.attendeeId {
            let me = LeaderboardEntry(id: attendeeId, nickname: attendee.nickname, pointsEarned: attendee.pointsEarned)
            let rows = leaderboardRows(board, me: me)
            VStack(spacing: 4) {
                Text("Points earned. Spending them does not move you down.")
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.bottom, 8)
                ForEach(Array(rows.enumerated()), id: \.element.entry.id) { index, row in
                    if index == board.top.count {
                        Text("···").foregroundStyle(.secondary)
                    }
                    rowView(row, mine: row.entry.id == attendeeId)
                }
            }
            .padding(.vertical, 8)
        } else if failed {
            VStack(spacing: 12) {
                Text("Could not load the leaderboard.")
                    .foregroundStyle(.secondary)
                Button("Try again") { Task { await load() } }
            }
            .padding(.top, 32)
        } else {
            ProgressView().padding(.top, 32)
        }
    }

    private func rowView(_ row: LeaderboardRow, mine: Bool) -> some View {
        HStack(spacing: 12) {
            Text(row.rank, format: .number)
                .foregroundStyle(.secondary)
                .frame(minWidth: 48, alignment: .leading)
            Text(mine ? row.entry.nickname + " (you)" : row.entry.nickname)
                .lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
            Text(row.entry.pointsEarned, format: .number)
        }
        .fontWeight(mine ? .semibold : .regular)
        .monospacedDigit()
        .padding(.horizontal, 12)
        .frame(minHeight: 40)
        .background(mine ? Color.huntRaised : .clear, in: RoundedRectangle(cornerRadius: 8))
        .accessibilityElement(children: .combine)
    }

    private func load() async {
        do {
            try await store.refreshLeaderboard()
            failed = false
        } catch {
            failed = true
        }
    }
}

#Preview("Outside the top 20") {
    let store = AttendeeStore.sample(onboarded: true)
    return NavigationStack { LeaderboardView(store: store).background(Color.huntBackground) }
        .task { try? await store.listen(attendeeId: "sample-attendee") }
        .preferredColorScheme(.dark)
}
