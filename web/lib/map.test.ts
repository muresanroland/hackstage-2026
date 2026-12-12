import { expect, test } from "vitest";
import { glowSize, placeLabels } from "./map";

test("a brand's glows keep 7 to 22 cqw; the organiser's 100 are smaller", () => {
  expect(glowSize(0, 12)).toBe(7);
  expect(glowSize(1, 18)).toBe(22);
  expect(glowSize(1, 100)).toBeCloseTo(22 * Math.sqrt(0.18));
  expect(glowSize(0.5, 100)).toBeLessThan(glowSize(0.5, 18));
});

const spot = (x: number, y: number, scans: number, name = "Coca-Cola") => ({ position: { x, y }, scans, name });

test("labels far apart all go below their dots", () => {
  expect(placeLabels([spot(10, 10, 5), spot(60, 60, 9)])).toEqual(["below", "below"]);
});

test("two labels that would overlap split above and below", () => {
  // Coca-Cola 690 and Ursus 682 on the organiser's map, Ursus's dot just below: 690 goes above, clear of it.
  expect(placeLabels([spot(70, 60, 682, "Ursus"), spot(70, 58, 690)])).toEqual(["below", "above"]);
});

test("a label does not cover another counted statuette's dot", () => {
  // Orion's label below its dot would cover Dubhe's dot just under it, so it goes above; Dubhe's goes below.
  expect(placeLabels([spot(60, 50, 511, "Orion"), spot(60, 54, 365, "Dubhe")])).toEqual(["above", "below"]);
});

test("crowded labels go below, above, right, left, then below anyway: a count is never hidden", () => {
  const five = [spot(50, 50, 9), spot(50, 46, 8), spot(50, 48, 7), spot(50, 48.5, 6), spot(50, 48.2, 5)];
  expect(placeLabels(five)).toEqual(["below", "above", "right", "left", "below"]);
});

test("zoomed in, the labels are smaller on the map, so close ones fit below", () => {
  const two = [spot(70, 60, 682, "Ursus"), spot(70, 58, 690)];
  expect(placeLabels(two, 1 / 5)).toEqual(["below", "below"]);
});
