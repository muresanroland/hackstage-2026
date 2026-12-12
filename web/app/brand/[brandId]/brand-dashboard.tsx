"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { collection, doc, limit, onSnapshot, orderBy, query, where, type Timestamp } from "firebase/firestore";
import { Bars, FestivalMap, Header, Num, TierName, Track } from "@/components/dashboard";
import { AGE_BANDS, TIERS, type Counter, type Position, type Share } from "@/contract/types";
import { stored, webFirestore } from "@/lib/firebase-web";

/** What the server renders into the page: no counts, those come live. */
export type BrandStatuette = { id: string; name: string; position: Position; released: number };

type Row = Share & { id: string; fresh: boolean };

export function BrandDashboard({
  brandId,
  name,
  logo,
  statuettes,
}: {
  brandId: string;
  name: string;
  logo: string | null;
  statuettes: BrandStatuette[];
}) {
  const [counter, setCounter] = useState<Counter | null>(null);
  const [shares, setShares] = useState<Row[]>([]);

  useEffect(() => {
    const db = webFirestore();
    const stopCounter = onSnapshot(doc(db, "counters", brandId).withConverter(stored<Counter>()), (snapshot) =>
      setCounter(snapshot.data() ?? null),
    );
    // A row not in the first answer is new: it flashes once, when it mounts.
    const seen = new Set<string>();
    let first = true;
    const stopShares = onSnapshot(
      query(
        collection(db, "shares").withConverter(stored<Omit<Share, "at"> & { at: Timestamp }>()),
        where("brandId", "==", brandId),
        orderBy("at", "desc"),
        limit(20),
      ),
      (snapshot) => {
        setShares(
          snapshot.docs.map((d) => ({ ...d.data(), at: d.data().at.toDate(), id: d.id, fresh: !first && !seen.has(d.id) })),
        );
        for (const d of snapshot.docs) seen.add(d.id);
        first = false;
      },
    );
    return () => {
      stopCounter();
      stopShares();
    };
  }, [brandId]);

  const nameOf = new Map(statuettes.map((s) => [s.id, s.name]));

  return (
    <div>
      <Header sub="Brand dashboard" on="brand" brand={{ id: brandId, name }}>
        <span className="mark">
          {logo ? <Image src={logo} alt={name} width={160} height={32} unoptimized /> : name}
        </span>
      </Header>
      {!counter ? (
        <p className="page note">Waiting for the numbers…</p>
      ) : (
        <div className="page">
          <div className="hero">
            <div className="kpi">
              <span>Scans</span>
              <Num value={counter.scans} />
              <em>at your {statuettes.length} statuettes</em>
            </div>
            <div className="kpi">
              <span>Unique visitors</span>
              <Num value={counter.uniqueVisitors} />
              <em>attendees who scanned at least once</em>
            </div>
            <div className="kpi">
              <span>Completions</span>
              <Num value={TIERS.reduce((total, tier) => total + counter.completions[tier], 0)} />
              <em>
                <Track n={3} />
                <Num value={counter.completions.gold} /> at gold
              </em>
            </div>
            <div className="kpi">
              <span>Shared videos</span>
              <Num value={counter.sharedVideos} />
              <em>with your brand in them</em>
            </div>
          </div>

          <div className="three">
            <div className="card">
              <h2>From scan to shared video</h2>
              <Bars
                rows={[
                  { label: "Scans", value: counter.scans },
                  { label: "Unique visitors", value: counter.uniqueVisitors },
                  { label: <><Track n={1} />Claims (bronze)</>, value: counter.completions.bronze },
                  { label: <><Track n={2} />Silver</>, value: counter.completions.silver },
                  { label: <><Track n={3} />Gold</>, value: counter.completions.gold },
                  { label: "Shared videos", value: counter.sharedVideos, hot: true },
                ]}
              />
              <p className="note foot">
                <span>
                  Points given out <Num value={counter.pointsGivenOut} />
                </span>
                <span>
                  Redemptions of your rewards <Num value={counter.redemptions ?? 0} />
                </span>
              </p>
            </div>
            <div className="card">
              <h2>Unique visitors by age band</h2>
              <Bars rows={AGE_BANDS.map((band) => ({ label: band, value: counter.visitorsByAgeBand[band] }))} />
              <h2>Completions by tier</h2>
              <Bars
                rows={TIERS.map((tier, i) => ({
                  label: <><TierName tier={tier} />{i ? "" : " (claims)"}</>,
                  value: counter.completions[tier],
                }))}
              />
            </div>
            <div className="card">
              <h2>Where your scans happen</h2>
              <FestivalMap spots={statuettes.map((s) => ({ ...s, scans: counter.statuettes?.[s.id]?.scans ?? 0 }))} />
            </div>
          </div>

          <div className="two">
            <div className="card">
              <h2>Shared videos with {name}</h2>
              <table>
                <thead>
                  <tr>
                    <th>Statuette</th>
                    <th>Tier</th>
                    <th>Shared at</th>
                    <th>Age band</th>
                  </tr>
                </thead>
                <tbody>
                  {shares.map((share) => (
                    <tr key={share.id} className={share.fresh ? "flash" : undefined}>
                      <td>{nameOf.get(share.statuetteId) ?? share.statuetteId}</td>
                      <td>
                        <TierName tier={share.tier} />
                      </td>
                      <td>{share.at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</td>
                      <td>{share.ageBand}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card">
              <h2>Releases and boost</h2>
              {statuettes.map((s) => (
                <div className="ctlrow" key={s.id}>
                  <b>{s.name}</b>
                  {s.released < 3 ? (
                    <>
                      <TierName tier={TIERS[s.released - 1]} />
                      <button type="button" className="ctl">
                        Release {TIERS[s.released]}
                      </button>
                    </>
                  ) : (
                    <span className="tl">
                      <Track n={3} />
                      Every tier released
                    </span>
                  )}
                </div>
              ))}
              <div className="ctlrow">
                <b>
                  Boost
                  <small className="note">
                    +100 points per completion on your statuettes, for one hour. Attendees are notified.
                  </small>
                </b>
                <button type="button" className="ctl">
                  Start a boost
                </button>
              </div>
              <p className="note foot">Static in the demo: the buttons do nothing real.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
