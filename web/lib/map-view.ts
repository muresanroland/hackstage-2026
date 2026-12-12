// The map modal's zoom and drag, after prototypes/dashboards.html (hackstage-2026-afr.11): the map is fitted
// into the viewport at k = 1, then moved by x, y (px) and scaled by k, from 1 to 10.

/** Where the map is: translate(x, y) then scale(k). */
export type View = { x: number; y: number; k: number };
/** The viewport's size in px. */
export type Box = { w: number; h: number };

const RATIO = 930 / 740;
export const MAX_ZOOM = 10;

/** The map's width at k = 1: as large as fits the viewport. */
export const fitWidth = (box: Box) => Math.min(box.w, box.h * RATIO);

/** The map never leaves the screen: centred along an axis where it is smaller than the viewport, else no gap at either edge. */
export function clampView(view: View, box: Box): View {
  const w = fitWidth(box) * view.k;
  const along = (at: number, size: number, room: number) =>
    size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, at));
  return { k: view.k, x: along(view.x, w, box.w), y: along(view.y, w / RATIO, box.h) };
}

/** The whole map, centred. */
export const fitView = (box: Box) => clampView({ x: 0, y: 0, k: 1 }, box);

/** Zooms by the factor f, keeping the point (cx, cy) of the viewport where it is. */
export function zoomAt(view: View, box: Box, cx: number, cy: number, f: number): View {
  const k = Math.min(MAX_ZOOM, Math.max(1, view.k * f));
  const g = k / view.k;
  return clampView({ x: cx - (cx - view.x) * g, y: cy - (cy - view.y) * g, k }, box);
}

/** Drags by (dx, dy). */
export const moveBy = (view: View, box: Box, dx: number, dy: number) =>
  clampView({ ...view, x: view.x + dx, y: view.y + dy }, box);
