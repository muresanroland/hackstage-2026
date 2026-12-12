# Prototypes

The two throwaway prototypes the demo's design was decided on, cut down to the chosen options. Each is one HTML file with fake data: open it in a browser. They are not production code; the apps are in `web/` and `ios/`.

| File | Shows | Chosen | Ticket |
| --- | --- | --- | --- |
| `dashboards.html` | The brand dashboard and the organiser dashboard | The scoreboard layout (the numbers lead), with the map card opening into a modal that zooms and drags | `hackstage-2026-afr.11` |
| `ios-screens.html` | The iOS app's screens and the stage path | Five tabs with Scan in the middle, the full-screen map, the astronaut tier look, the named share buttons | `hackstage-2026-afr.12` |

Both share one look (`hackstage-2026-bfp`): a near-grey night ramp, pink as the only accent, the site map as the one place with colour, and the tier track (three dots, filled up to the tier) wherever a tier is shown. The dashboards load Space Grotesk and Space Mono from Google Fonts and fall back to the system font offline.

The white bar at the bottom of each page is the prototype's, not part of the design:

- **Dashboards**: the "Brand / Organiser" tabs in the header switch the dashboard. Key 1 simulates the stage scan, key 2 the gold completion and the verified share, key 0 resets.
- **iOS screens**: press Scan in the phone, then key 1 to hold the stage statuette to it (keys 2 to 4 hold other tags). Key O opens the onboarding, key 0 resets.

The data, names and numbers are placeholders, not the seed; where the plan changed afterwards (the brand on stage, the statuette names, the number of statuettes), the tickets hold the answer (`bd show <id>`).

One exception to "not production code": `web/scripts/render-festival-map.mjs` renders the festival map image from `drawSite()` in `dashboards.html`, so a change to that drawing changes the map once the image is made again (`web/README.md`).

The originals, with the options that were not chosen and the switchers between them, are on the branches `prototype/dashboards` and `prototype/ios-screens`.
