import SwiftUI
import UIKit

/// The hints to draw: a claimed statuette is shown by its pin instead, so its hint is left out.
func unclaimedHints(_ hints: [String: Position], statuettes: [String: MyStatuette]) -> [String: Position] {
    let claimed = Set(statuettes.values.filter { $0.tier != nil }.map(\.hintId))
    return hints.filter { !claimed.contains($0.key) }
}

/// The Map tab: the festival map filling the tab, a circle for each statuette the attendee has not claimed,
/// a pin for each one they have, the "x/y claimed" chip and the legend.
struct MapTab: View {
    let hints: [String: Position]
    let statuettes: [String: MyStatuette]

    @State private var hintOpen = false
    @State private var pinned: MyStatuette?
    @State private var legendOpen = false

    var body: some View {
        let pins = statuettes.values.filter { $0.tier != nil }.sorted { $0.statuetteId < $1.statuetteId }
        ZoomableMap(marks: MapMarks(
            hints: unclaimedHints(hints, statuettes: statuettes),
            pins: pins,
            openHint: { hintOpen = true },
            openPin: { pinned = $0 }
        ))
            .overlay(alignment: .topLeading) {
                Text("\(pins.count)/\(hints.count) claimed")
                    .font(.footnote.weight(.semibold))
                    .mapCard()
            }
            .overlay(alignment: .bottomLeading) { legend }
            .sheet(isPresented: $hintOpen) {
                VStack(spacing: 8) {
                    Text("Hidden statuette")
                        .font(.title3.weight(.semibold))
                    Text("It is somewhere inside the circle. Find it and scan it to see whose it is and what it asks.")
                        .foregroundStyle(.secondary)
                }
                .multilineTextAlignment(.center)
                .padding(24)
                .presentationDetents([.medium])
                .presentationBackground(Color.huntPanel)
            }
            .navigationDestination(item: $pinned) { StatuetteScreen(statuette: $0, scanned: false) }
    }

    private var legend: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button { legendOpen.toggle() } label: {
                HStack(spacing: 4) {
                    Text("Legend")
                        .fontWeight(.semibold)
                    Image(systemName: legendOpen ? "chevron.down" : "chevron.up")
                }
                .foregroundStyle(.primary)
            }
            if legendOpen {
                Label { Text("A statuette is inside") } icon: { HintCircle().frame(width: 16, height: 16) }
                Label { Text("Yours, the ring is your tier") } icon: {
                    Circle()
                        .fill(Color.huntUnclaimed)
                        .frame(width: 12, height: 12)
                        .ringed(Tier.gold.color)
                }
                Label { Text("Challenge available") } icon: { Circle().fill(Color.huntPink).frame(width: 8, height: 8) }
            }
        }
        .font(.footnote)
        .foregroundStyle(.secondary)
        .mapCard()
    }
}

/// The circles and pins, laid out over the map at its zoomed size: circles grow with the zoom, pins keep their size.
struct MapMarks: View {
    let hints: [String: Position]
    let pins: [MyStatuette]
    let openHint: () -> Void
    let openPin: (MyStatuette) -> Void

    var body: some View {
        GeometryReader { map in
            let point = { (position: Position) in
                CGPoint(x: position.x / 100 * map.size.width, y: position.y / 100 * map.size.height)
            }
            ForEach(hints.sorted { $0.key < $1.key }, id: \.key) { hint in
                // The seed draws a hint circle 6 % of the map's width across.
                Button(action: openHint) { HintCircle() }
                    .frame(width: map.size.width * 0.06, height: map.size.width * 0.06)
                    .position(point(hint.value))
                    .accessibilityLabel("Hidden statuette")
            }
            ForEach(pins, id: \.statuetteId) { statuette in
                if let position = statuette.position, let tier = statuette.tier {
                    Button { openPin(statuette) } label: { pin(statuette, tier: tier) }
                        .position(point(position))
                        .accessibilityLabel("\(statuette.name), \(statuette.brandName), \(tier.name)"
                            + (statuette.next == nil ? "" : ", challenge available"))
                }
            }
        }
    }

    /// The brand's logo, looked up as the statuette screen does, or its initial until the logo is in the app.
    private func pin(_ statuette: MyStatuette, tier: Tier) -> some View {
        Group {
            if let logo = UIImage(named: statuette.brandId ?? "nibiru") {
                Image(uiImage: logo).resizable().scaledToFit().clipShape(Circle())
            } else {
                Text(statuette.brandName.prefix(1))
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(.white)
            }
        }
        .frame(width: 26, height: 26)
        .background(Color.huntPanel, in: Circle())
        .ringed(tier.color)
        .overlay(alignment: .topTrailing) {
            if statuette.next != nil {
                Circle()
                    .fill(Color.huntPink)
                    .frame(width: 8, height: 8)
                    .padding(2)
                    .background(Color.huntBackground, in: Circle())
            }
        }
    }
}

private struct HintCircle: View {
    var body: some View {
        Circle()
            .fill(Color.huntPink.opacity(0.16))
            .stroke(Color.huntPink.opacity(0.6), lineWidth: 1)
    }
}

private extension View {
    /// A ring in the tier colour, set off from the mark by a thin dark gap.
    func ringed(_ color: Color) -> some View {
        padding(2)
            .background(Color.huntBackground, in: Circle())
            .padding(2)
            .background(color, in: Circle())
    }

    /// The chip and the legend: a dark card floating over the map.
    func mapCard() -> some View {
        padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(Color.huntBackground.opacity(0.92), in: RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(.white.opacity(0.08)))
            .padding(12)
    }
}

/// The map image in a UIScrollView, so drag and pinch are the system's own: at the smallest zoom the image fills
/// the view, it zooms up to 4 times, and it never shows past its edges. The marks are SwiftUI laid over the image
/// at its zoomed size rather than zoomed with it, so they stay sharp.
private struct ZoomableMap: UIViewRepresentable {
    let marks: MapMarks

    func makeUIView(context: Context) -> MapScrollView { MapScrollView(marks: marks) }

    func updateUIView(_ view: MapScrollView, context: Context) { view.marks.rootView = marks }
}

private final class MapScrollView: UIScrollView, UIScrollViewDelegate {
    let marks: UIHostingController<MapMarks>
    /// assets/festival-map.png, referenced by the project.
    private let image = UIImageView(image: UIImage(named: "festival-map"))
    private var filledSize = CGSize.zero

    init(marks: MapMarks) {
        self.marks = UIHostingController(rootView: marks)
        super.init(frame: .zero)
        delegate = self
        maximumZoomScale = 4
        bounces = false
        bouncesZoom = false
        showsHorizontalScrollIndicator = false
        showsVerticalScrollIndicator = false
        contentInsetAdjustmentBehavior = .never
        self.marks.safeAreaRegions = []
        self.marks.view.backgroundColor = .clear
        addSubview(image)
        addSubview(self.marks.view)
    }

    required init?(coder: NSCoder) { nil }

    /// When the view changes size: zoom 1 is the image filling it, centred.
    override func layoutSubviews() {
        super.layoutSubviews()
        guard bounds.size != filledSize, let size = image.image?.size else { return }
        filledSize = bounds.size
        let scale = max(bounds.width / size.width, bounds.height / size.height)
        zoomScale = 1
        image.frame = CGRect(x: 0, y: 0, width: size.width * scale, height: size.height * scale)
        contentSize = image.frame.size
        contentOffset = CGPoint(x: (contentSize.width - bounds.width) / 2, y: (contentSize.height - bounds.height) / 2)
        marks.view.frame = image.frame
    }

    func viewForZooming(in scrollView: UIScrollView) -> UIView? { image }

    func scrollViewDidZoom(_ scrollView: UIScrollView) { marks.view.frame = image.frame }
}

#Preview("100 hints, two claimed") {
    let vega = MyStatuette(
        statuetteId: "S001", hintId: "h0", name: "Vega", brandId: "coca-cola", brandName: "Coca-Cola", tier: .silver,
        completed: [],
        next: NextChallenge(
            tier: .gold, kind: .videoShare, title: "Your video with the astronaut",
            line: "Take a selfie, get your video with the astronaut, and share it.", points: 500, video: "coca-cola-nibiru"
        ),
        position: Position(x: 31, y: 65), scans: 3
    )
    let orion = MyStatuette(
        statuetteId: "S002", hintId: "h1", name: "Orion", brandId: "coca-cola", brandName: "Coca-Cola", tier: .bronze,
        completed: [], next: nil, position: Position(x: 57, y: 33), scans: 1
    )
    let hints = Dictionary(uniqueKeysWithValues: (0..<100).map { i in
        ("h\(i)", Position(x: 10 + Double(i * 37 % 76), y: 20 + Double(i * 61 % 76)))
    })
    return NavigationStack { MapTab(hints: hints, statuettes: ["S001": vega, "S002": orion]) }
        .preferredColorScheme(.dark)
}
