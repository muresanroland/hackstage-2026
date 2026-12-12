import { expect, test } from "vitest";
import { fitView, fitWidth, moveBy, zoomAt } from "./map-view.ts";

// A wide viewport: the map fits its height, 930 x 740 px at k = 1.
const box = { w: 1500, h: 740 };

test("fit: the whole map, as large as fits, centred", () => {
  expect(fitWidth(box)).toBe(930);
  expect(fitView(box)).toEqual({ x: 285, y: 0, k: 1 });
  expect(fitView({ w: 930, h: 2000 })).toEqual({ x: 0, y: 630, k: 1 });
});

test("zoom keeps the point under the pointer where it is", () => {
  const view = zoomAt(fitView(box), box, 750, 370, 2);
  expect(view).toEqual({ x: -180, y: -370, k: 2 });
  // the map point under (750, 370) was (465, 370) at k = 1 and still is
  expect([(750 - view.x) / view.k, (370 - view.y) / view.k]).toEqual([465, 370]);
});

test("zoom stays between 1 and 10 times", () => {
  expect(zoomAt(fitView(box), box, 750, 370, 50).k).toBe(10);
  expect(zoomAt(fitView(box), box, 750, 370, 0.1)).toEqual(fitView(box));
});

test("the map cannot be dragged off the screen", () => {
  const zoomed = zoomAt(fitView(box), box, 750, 370, 2); // 1860 x 1480 px
  expect(moveBy(zoomed, box, 10_000, 10_000)).toEqual({ x: 0, y: 0, k: 2 });
  expect(moveBy(zoomed, box, -10_000, -10_000)).toEqual({ x: -360, y: -740, k: 2 });
  // along an axis where the map is smaller than the viewport, it stays centred
  expect(moveBy(fitView(box), box, 300, 0)).toEqual(fitView(box));
});
