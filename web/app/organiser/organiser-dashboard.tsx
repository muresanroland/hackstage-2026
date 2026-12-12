"use client";

import { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { AgeBandsAndTiers, Bars, Header, Hero, Num, TierName, ZoomableMap, fmt, useChanges } from "@/components/dashboard";
import { TIERS, type ChallengeKind, type Counter, type Position } from "@/contract/types";
import { stored, webFirestore } from "@/lib/firebase-web";
import { ORGANISER, scansByBrand, withCounts } from "@/lib/organiser";

/** What the server renders into the page: no counts, those come live. kinds: the released tiers' challenge kinds. */
export type OrganiserStatuette = {
  id: string;
  name: string;
  brandId: string | null;
  position: Position;
  released: number;
  kinds: ChallengeKind[];
};

/** The stage statuette's brand: the Brand tab opens its dashboard. */
const STAGE_BRAND = { id: "coca-cola", name: "Coca-Cola" };
/** With 100 statuettes, the map shows a scan count only for the most scanned. */
const MAP_COUNTS = 10;

export function OrganiserDashboard({
  brands,
  statuettes,
}: {
  brands: { id: string; name: string }[];
  statuettes: OrganiserStatuette[];
}) {
  const [counters, setCounters] = useState<Record<string, Counter> | null>(null);

  useEffect(
    () =>
      onSnapshot(collection(webFirestore(), "counters").withConverter(stored<Counter>()), (snapshot) =>
        setCounters(Object.fromEntries(snapshot.docs.map((d) => [d.id, d.data()]))),
      ),
    [],
  );

  const festival = counters?.festival;
  const nameOf = new Map([...brands, ORGANISER].map((b) => [b.id, b.name]));
  const rows = counters ? withCounts(statuettes, counters) : [];

  return (
    <div>
      <Header sub="Organiser dashboard" on="organiser" brand={STAGE_BRAND} />
      {!counters || !festival ? (
        <p className="page note">Waiting for the numbers…</p>
      ) : (
        <div className="page">
          <Hero counter={festival} scansNote={`at all ${statuettes.length} statuettes`} videosNote="across all brands" />

          <div className="three">
            <div className="card">
              <h2>Scans by brand</h2>
              <Bars rows={scansByBrand(counters, brands)} />
              <p className="note foot">
                <span>
                  Points given out <Num value={festival.pointsGivenOut} />
                </span>
              </p>
            </div>
            <AgeBandsAndTiers counter={festival} />
            <div className="card">
              <h2>Scan heat</h2>
              {/* Most scanned last, so their glows and counts sit on top. */}
              <ZoomableMap
                title="Organiser: scans at every statuette"
                spots={rows
                  .map((s, i) => ({ ...s, name: s.brandId ? (nameOf.get(s.brandId) ?? s.brandId) : "Organiser", quiet: i >= MAP_COUNTS }))
                  .reverse()}
              />
            </div>
          </div>

          <div className="card">
            <h2>Statuettes</h2>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Statuette</th>
                    <th>Allocated to</th>
                    <th>Released</th>
                    <th>Current challenges</th>
                    <th className="r">Scans</th>
                    <th className="r">Completions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((s) => (
                    <StatuetteRow key={s.id} statuette={s} allocations={nameOf} />
                  ))}
                </tbody>
              </table>
            </div>
            <p className="note foot">
              Allocation is static in the demo. &quot;{ORGANISER.name}&quot; statuettes are run by the organiser.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** A table row that flashes when the statuette's scans or completions change. */
function StatuetteRow({
  statuette: s,
  allocations,
}: {
  statuette: OrganiserStatuette & { scans: number; completions: number };
  allocations: Map<string, string>;
}) {
  const changes = useChanges(s.scans) + useChanges(s.completions);
  return (
    <tr key={changes} className={changes ? "flash" : undefined}>
      <td>{s.name}</td>
      <td>
        <select className="ctl" defaultValue={s.brandId ?? ORGANISER.id} aria-label={`Allocation of ${s.name}`}>
          {[...allocations].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </td>
      <td>
        <TierName tier={TIERS[s.released - 1]} />
      </td>
      <td>{s.kinds.join(", ")}</td>
      <td className="r">{fmt(s.scans)}</td>
      <td className="r">{fmt(s.completions)}</td>
    </tr>
  );
}
