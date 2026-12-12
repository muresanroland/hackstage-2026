// The organiser dashboard's numbers, worked out from the whole counters collection (hackstage-2026-ek3.8).
import { TIERS, type Counter } from "../contract/types";

/** counters/organiser holds the statuettes the organiser runs itself. */
export const ORGANISER = { id: "organiser", name: "Organiser (unallocated)" };

/** Scans per brand, with the organiser's own statuettes as one row, most scans first. */
export function scansByBrand(counters: Record<string, Counter>, brands: { id: string; name: string }[]) {
  return [...brands, ORGANISER]
    .map(({ id, name }) => ({ id, label: name, value: counters[id]?.scans ?? 0 }))
    .sort((a, b) => b.value - a.value);
}

/** Each statuette with its scans and completions (every tier) from the brand and organiser counters, most scans first. */
export function withCounts<S extends { id: string }>(statuettes: S[], counters: Record<string, Counter>) {
  const counts = new Map(Object.values(counters).flatMap((counter) => Object.entries(counter.statuettes ?? {})));
  return statuettes
    .map((s) => {
      const n = counts.get(s.id);
      return { ...s, scans: n?.scans ?? 0, completions: n ? TIERS.reduce((total, tier) => total + n.completions[tier], 0) : 0 };
    })
    .sort((a, b) => b.scans - a.scans);
}
