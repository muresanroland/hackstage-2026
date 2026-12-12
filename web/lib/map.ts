// The festival map's layout maths, in cqw (percent of the map's width). Pure, so it is tested without a browser.
import type { Position } from "@/contract/types";

/** The map's height in cqw: the image is 930 x 740. */
const HEIGHT = (100 * 740) / 930;

/**
 * A glow's diameter in cqw for a strength from 0 to 1 (scans over the map's most scanned): 7 to 22 on a brand's map
 * (12 to 18 statuettes), shrunk by the square root of 18 over the count above 18, so the organiser's 100 glows cover
 * about as much of the site as a brand's and still show where the heat is.
 */
export function glowSize(strength: number, spots: number) {
  return (7 + 15 * strength) * Math.min(1, Math.sqrt(18 / spots));
}

const PLACES = ["below", "above", "right", "left"] as const;
export type LabelPlace = (typeof PLACES)[number];

/** A box in cqw: left, top, right, bottom. */
type Box = [number, number, number, number];
const overlaps = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/**
 * Where each spot's label (its scan count over its name) goes: below the dot, else above, right or left of it, the
 * first where it overlaps no label placed before it and no other labelled dot; below when none is free (a count is
 * never hidden). The most scanned are placed first, so they keep theirs. scale: the labels' size on the map, 1 / the
 * zoom in the modal, where labels keep their size on screen as the map grows.
 * ponytail: the label's box is estimated from its text length at the 1920 x 1080 projector size (the counts' 15 px and
 * the names' 11 px on a 716 px wide map); measure the rendered labels if the map is shown much larger or smaller.
 */
export function placeLabels(spots: { position: Position; scans: number; name: string }[], scale = 1): LabelPlace[] {
  const places: LabelPlace[] = spots.map(() => "below");
  const xy = (p: Position) => [p.x, (p.y * HEIGHT) / 100];
  const [gap, dot, height] = [1.4 * scale, 0.65 * scale, 4.5 * scale];
  const taken: Box[] = spots.map(({ position }) => {
    const [x, y] = xy(position);
    return [x - dot, y - dot, x + dot, y + dot];
  });
  const order = spots.map((_, i) => i).sort((a, b) => spots[b].scans - spots[a].scans);
  for (const i of order) {
    const { position, scans, name } = spots[i];
    const [x, y] = xy(position);
    const width = scale * Math.max(1.3 * scans.toLocaleString("en-US").length + 1.1, 0.95 * name.length);
    const half = width / 2;
    const boxes: Record<LabelPlace, Box> = {
      below: [x - half, y + gap, x + half, y + gap + height],
      above: [x - half, y - gap - height, x + half, y - gap],
      right: [x + gap, y - height / 2, x + gap + width, y + height / 2],
      left: [x - gap - width, y - height / 2, x - gap, y + height / 2],
    };
    places[i] = PLACES.find((p) => !taken.some((box) => overlaps(box, boxes[p]))) ?? "below";
    taken.push(boxes[places[i]]);
  }
  return places;
}
