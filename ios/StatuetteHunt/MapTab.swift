import SwiftUI
import UIKit

/// The attendee's claimed statuettes, in statuette id order: the Map tab's pins and the Collection tab's rows.
func claimedStatuettes(_ statuettes: [String: MyStatuette]) -> [MyStatuette] {
    statuettes.values.filter { $0.tier != nil }.sorted { $0.statuetteId < $1.statuetteId }
}

/// The hints of the statuettes not claimed: a claimed statuette is shown by its pin instead, so its hint is left out.
func unclaimedHints(_ hints: [String: Position], statuettes: [String: MyStatuette]) -> [String: Position] {
    let claimed = Set(claimedStatuettes(statuettes).map(\.hintId))
    return hints.filter { !claimed.contains($0.key) }
}

/// How far the map zooms in: 4 times its size when it fills the tab.
let maxMapZoom: CGFloat = 4

/// Hints close together on screen, shown as one number at their average position, or one hint, shown as its circle.
struct HintGroup: Equatable {
    var hintIds: [String]
    var position: Position
}

/// The hints grouped by the square of the map they fall in, a square being 84 points across at the zoom's step, for the
/// map shown `zoom` times its size at zoom 1, `mapSize`. The zoom is rounded down to a half step (1, 1.41, 2, 2.83, 4),
/// so the groups change only when a step is crossed and do not flicker; at the deepest step every hint is its own
/// circle, since a number there could not be zoomed into. In order of first hint id, each group's ids in order.
func hintGroups(_ hints: [String: Position], mapSize: CGSize, zoom: CGFloat) -> [HintGroup] {
    let square: CGFloat = 84
    let step = pow(2, (log2(zoom) * 2 + 0.01).rounded(.down) / 2)
    // ponytail: a fixed grid, as the prototype has: hints either side of a square's edge stay apart and neighbouring
    // numbers can touch; distance-based grouping if that shows at the festival.
    let squares = Dictionary(grouping: hints.sorted { $0.key < $1.key }) { hint in
        guard step < maxMapZoom else { return hint.key }
        let x = Int(hint.value.x / 100 * mapSize.width * step / square)
        let y = Int(hint.value.y / 100 * mapSize.height * step / square)
        return "\(x):\(y)"
    }
    return squares.values.map { hints in
        let count = Double(hints.count)
        return HintGroup(
            hintIds: hints.map(\.key),
            position: Position(x: hints.map(\.value.x).reduce(0, +) / count, y: hints.map(\.value.y).reduce(0, +) / count)
        )
    }
    .sorted { $0.hintIds[0] < $1.hintIds[0] }
}

/// The Map tab: the festival map filling the tab, a circle for each statuette the attendee has not claimed (a number
/// where several are close together), a pin for each one they have, the "x/y claimed" chip and the legend.
struct MapTab: View {
    let hints: [String: Position]
    let statuettes: [String: MyStatuette]

    @State private var hintOpen = false
    @State private var pinned: MyStatuette?
    @State private var legendOpen = false

    var body: some View {
        let pins = claimedStatuettes(statuettes)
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
            .navigationDestination(item: $pinned) { StatuetteScreen(statuette: $0, start: nil) }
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
                Label { Text("Several here: zoom in") } icon: { GroupChip(count: 3, small: true) }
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

/// The circles, numbers and pins, laid out over the map at its zoomed size: circles grow with the zoom, numbers and
/// pins keep their size. Pins are never grouped.
struct MapMarks: View {
    let hints: [String: Position]
    let pins: [MyStatuette]
    let openHint: () -> Void
    let openPin: (MyStatuette) -> Void
    /// The map's zoom and the way to zoom in on a number, both set by the map's scroll view.
    var zoom: CGFloat = 1
    var zoomIn: (Position) -> Void = { _ in }

    var body: some View {
        GeometryReader { map in
            let point = { (position: Position) in
                CGPoint(x: position.x / 100 * map.size.width, y: position.y / 100 * map.size.height)
            }
            // Before the map is laid out its size is zero, which would put every hint in one number.
            let filled = map.size == .zero ? [:] : hints
            ForEach(
                hintGroups(filled, mapSize: CGSize(width: map.size.width / zoom, height: map.size.height / zoom), zoom: zoom),
                id: \.hintIds
            ) { group in
                if group.hintIds.count == 1 {
                    // The seed draws a hint circle 6 % of the map's width across.
                    Button(action: openHint) { HintCircle() }
                        .frame(width: map.size.width * 0.06, height: map.size.width * 0.06)
                        .position(point(group.position))
                        .accessibilityLabel("Hidden statuette")
                } else {
                    Button { zoomIn(group.position) } label: { GroupChip(count: group.hintIds.count) }
                        .position(point(group.position))
                        .accessibilityLabel("\(group.hintIds.count) hidden statuettes, zoom in")
                }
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

/// The number of hints in a group: a dark chip with a pink ring, or the legend's smaller one.
private struct GroupChip: View {
    let count: Int
    var small = false

    var body: some View {
        let height: CGFloat = small ? 20 : 32
        Text("\(count)")
            .font(.system(size: small ? 11 : 13, weight: .semibold))
            .foregroundStyle(.white)
            .padding(.horizontal, small ? 4 : 8)
            .frame(minWidth: height, minHeight: height)
            .background(Color.huntPanel, in: Capsule())
            .overlay(Capsule().strokeBorder(Color.huntPink.opacity(0.6)))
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

    func updateUIView(_ view: MapScrollView, context: Context) { view.show(marks) }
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
        maximumZoomScale = maxMapZoom
        bounces = false
        bouncesZoom = false
        showsHorizontalScrollIndicator = false
        showsVerticalScrollIndicator = false
        contentInsetAdjustmentBehavior = .never
        self.marks.safeAreaRegions = []
        self.marks.view.backgroundColor = .clear
        addSubview(image)
        addSubview(self.marks.view)
        show(marks)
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

    func scrollViewDidZoom(_ scrollView: UIScrollView) {
        marks.view.frame = image.frame
        show(marks.rootView)
    }

    /// The marks with the zoom, for grouping the hints, and the way to zoom in on a number.
    func show(_ marks: MapMarks) {
        var marks = marks
        marks.zoom = zoomScale
        marks.zoomIn = { [weak self] in self?.zoomIn(on: $0) }
        self.marks.rootView = marks
    }

    /// Doubles the zoom, up to the most, centred on `position` as far as the map's edges allow.
    private func zoomIn(on position: Position) {
        let scale = min(maximumZoomScale, zoomScale * 2)
        let filled = image.bounds.size
        let visible = CGSize(width: bounds.width / scale, height: bounds.height / scale)
        zoom(to: CGRect(
            x: position.x / 100 * filled.width - visible.width / 2,
            y: position.y / 100 * filled.height - visible.height / 2,
            width: visible.width,
            height: visible.height
        ), animated: true)
    }
}

#Preview("100 hints, two claimed") {
    let store = AttendeeStore.sample(onboarded: true)
    return NavigationStack { MapTab(hints: store.hints, statuettes: store.statuettes) }
        .task { try? await store.listen(attendeeId: "sample-attendee") }
        .preferredColorScheme(.dark)
}
