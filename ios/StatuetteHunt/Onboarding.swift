import SwiftUI

let ageBands = ["18-24", "25-34", "35-44", "45+"]

/// The nickname as it is saved, or nil when it is not 1 to 16 characters after trimming.
func validNickname(_ text: String) -> String? {
    let nickname = text.trimmingCharacters(in: .whitespacesAndNewlines)
    return (1...16).contains(nickname.count) ? nickname : nil
}

struct OnboardingView: View {
    let store: AttendeeStore
    let attendeeId: String
    let done: () -> Void

    @State private var nickname = ""
    @State private var ageBand: String?
    @State private var saving = false
    @State private var failed = false

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                Text("Nibiru Hunt")
                    .font(.largeTitle.weight(.semibold))
                Text("Find the statuettes. Pick a nickname and your age band to start.")
                    .foregroundStyle(.secondary)
                TextField("Nickname", text: $nickname)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .padding(16)
                    .background(Color.huntPanel, in: RoundedRectangle(cornerRadius: 12))
                    .onChange(of: nickname) { nickname = String(nickname.prefix(16)) }
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                    ForEach(ageBands, id: \.self) { band in
                        let selected = ageBand == band
                        Button { ageBand = band } label: {
                            Text(band)
                                .fontWeight(.semibold)
                                .lineLimit(1)
                                .minimumScaleFactor(0.5)
                                .frame(maxWidth: .infinity)
                                .padding(16)
                                .foregroundStyle(selected ? Color.huntBackground : .primary)
                                .background(selected ? Color.huntPink : .huntPanel, in: RoundedRectangle(cornerRadius: 12))
                        }
                        .accessibilityLabel("Age band " + band.replacingOccurrences(of: "-", with: " to ").replacingOccurrences(of: "+", with: " and over"))
                        .accessibilityAddTraits(selected ? .isSelected : [])
                    }
                }
                Text("Both are kept as they are: you cannot change them later.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                if failed {
                    Text("Could not save. Check your connection and try again.")
                        .font(.footnote)
                        .foregroundStyle(.red)
                }
            }
            .multilineTextAlignment(.center)
            .padding(20)
            .padding(.top, 32)
        }
        .safeAreaInset(edge: .bottom) {
            Button(action: start) {
                Group {
                    if saving { ProgressView() } else { Text("Start the hunt") }
                }
                .font(.headline)
                .frame(maxWidth: .infinity)
                .padding(16)
                .foregroundStyle(Color.huntBackground)
                .background(Color.huntPink, in: RoundedRectangle(cornerRadius: 12))
            }
            .disabled(validNickname(nickname) == nil || ageBand == nil || saving)
            .opacity(validNickname(nickname) == nil || ageBand == nil ? 0.45 : 1)
            .padding(20)
            .background(Color.huntBackground)
        }
    }

    private func start() {
        guard let nickname = validNickname(nickname), let ageBand else { return }
        saving = true
        failed = false
        Task {
            do {
                try await store.onboard(attendeeId, nickname, ageBand)
                done()
            } catch {
                failed = true
                saving = false
            }
        }
    }
}
