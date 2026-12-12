import { expect, test } from "vitest";
import { generateSeed } from "../scripts/seed-data.ts";
import { scansByBrand, withCounts } from "./organiser.ts";

const seed = generateSeed(new Date("2026-12-12T20:00:00.000Z"));
const brands = Object.entries(seed.brands).map(([id, { name }]) => ({ id, name }));
const statuettes = Object.keys(seed.statuettes).map((id) => ({ id }));

test("scans by brand: one row per brand and the organiser's own as one row, most scans first", () => {
  expect(scansByBrand(seed.counters, brands)).toEqual([
    { id: "coca-cola", label: "Coca-Cola", value: 9_312 },
    { id: "ursus", label: "Ursus", value: 8_100 },
    { id: "lidl", label: "Lidl", value: 7_400 },
    { id: "emag", label: "eMAG", value: 7_000 },
    { id: "bt", label: "BT", value: 6_300 },
    { id: "red-bull", label: "Red Bull", value: 5_400 },
    { id: "organiser", label: "Organiser (unallocated)", value: 4_500 },
  ]);
});

test("scans by brand: a brand with no counter yet counts 0 and goes last", () => {
  expect(scansByBrand({}, [{ id: "new", name: "New" }]).map((row) => row.value)).toEqual([0, 0]);
  expect(scansByBrand(seed.counters, [{ id: "new", name: "New" }]).at(-1)).toEqual({ id: "new", label: "New", value: 0 });
});

test("statuettes: every one counted from its brand's or the organiser's counter, most scans first", () => {
  const rows = withCounts(statuettes, seed.counters);
  expect(rows).toHaveLength(100);
  expect(rows.reduce((total, row) => total + row.scans, 0)).toBe(seed.counters.festival.scans);
  expect(rows.every((row, i) => i === 0 || rows[i - 1].scans >= row.scans)).toBe(true);
  expect(rows.find((row) => row.id === "S001")).toEqual({ id: "S001", scans: 742, completions: 298 + 117 + 31 });
});

test("statuettes: one in no counter has 0 scans and 0 completions", () => {
  expect(withCounts([{ id: "S999" }], seed.counters)).toEqual([{ id: "S999", scans: 0, completions: 0 }]);
});
