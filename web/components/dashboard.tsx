"use client";

// The pieces both dashboards are built from, after prototypes/dashboards.html (hackstage-2026-afr.11, look hackstage-2026-bfp).
import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AGE_BANDS, TIERS, type Counter, type Position, type Tier } from "@/contract/types";

export const fmt = (n: number) => n.toLocaleString("en-US");
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** How many times the value has changed since the first render. */
export function useChanges(value: number) {
  const [seen, setSeen] = useState(value);
  const [changes, setChanges] = useState(0);
  if (value !== seen) {
    setSeen(value);
    setChanges(changes + 1);
  }
  return changes;
}

/** A number that flashes pink each time it changes: the new key restarts the animation. */
export function Num({ value, className = "num" }: { value: number; className?: string }) {
  const changes = useChanges(value);
  return (
    <b key={changes} className={changes ? `${className} flash` : className}>
      {fmt(value)}
    </b>
  );
}

/** The tier track: three dots, filled up to the tier (1 to 3). */
export function Track({ n }: { n: number }) {
  return (
    <span className="tt" aria-hidden="true">
      {TIERS.map((tier, i) => (
        <i key={tier} className={i < n ? "on" : undefined} />
      ))}
    </span>
  );
}

export function TierName({ tier }: { tier: Tier }) {
  return (
    <span className="tl">
      <Track n={TIERS.indexOf(tier) + 1} />
      {cap(tier)}
    </span>
  );
}

/** Horizontal bars, each scaled to the largest; "hot" makes a bar pink. Give rows an id when their order can change. */
export function Bars({ rows }: { rows: { id?: string; label: ReactNode; value: number; hot?: boolean }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <div className="bars" style={{ flexGrow: rows.length }}>
      {rows.map((row, i) => (
        <div className="bar" key={row.id ?? i}>
          <span>{row.label}</span>
          <span className="tr">
            <i className={row.hot ? "hot" : undefined} style={{ width: `${(row.value / max) * 100}%` }} />
          </span>
          <Num value={row.value} className="v" />
        </div>
      ))}
    </div>
  );
}

/** quiet: the glow only, without the scan count and the name. */
export type Spot = { id: string; name: string; position: Position; scans: number; quiet?: boolean };

/** The festival map with each statuette's glow, stronger with more scans, and its scan count unless quiet. */
export function FestivalMap({ spots }: { spots: Spot[] }) {
  const max = Math.max(1, ...spots.map((spot) => spot.scans));
  return (
    <div className="map">
      <Image src="/festival-map.png" alt="Nibiru site" fill sizes="40vw" priority />
      {spots.map((spot) => (
        <MapSpot key={spot.id} spot={spot} strength={spot.scans / max} />
      ))}
    </div>
  );
}

const heat = (t: number, a: number) => `rgba(255,79,176,${(a * (0.45 + 0.55 * t)).toFixed(2)})`;

function MapSpot({ spot, strength: t }: { spot: Spot; strength: number }) {
  const changes = useChanges(spot.scans);
  const size = `${7 + 15 * t}cqw`;
  return (
    <div
      key={changes}
      className={changes ? "st flash" : "st"}
      style={{ left: `${spot.position.x}%`, top: `${spot.position.y}%` }}
    >
      <i
        style={{
          width: size,
          height: size,
          background: `radial-gradient(circle,${heat(t, 0.9)} 0%,${heat(t, 0.4)} 38%,transparent 70%)`,
        }}
      />
      <u />
      {!spot.quiet && (
        <span>
          <b>{fmt(spot.scans)}</b>
          {spot.name}
        </span>
      )}
    </div>
  );
}

/** The four big numbers: scans, unique visitors, completions with the gold count, shared videos. */
export function Hero({ counter, scansNote, videosNote }: { counter: Counter; scansNote: string; videosNote: string }) {
  return (
    <div className="hero">
      <div className="kpi">
        <span>Scans</span>
        <Num value={counter.scans} />
        <em>{scansNote}</em>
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
        <em>{videosNote}</em>
      </div>
    </div>
  );
}

/** The card with unique visitors by age band and completions by tier. */
export function AgeBandsAndTiers({ counter }: { counter: Counter }) {
  return (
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
  );
}

/** The header with the "Brand / Organiser" tabs; children go after the title (the brand's logo or name). */
export function Header({
  sub,
  on,
  brand,
  children,
}: {
  sub: string;
  on: "brand" | "organiser";
  brand: { id: string; name: string };
  children?: ReactNode;
}) {
  return (
    <div className="top">
      <h1>
        Nibiru Hunt<small>{sub}</small>
      </h1>
      {children}
      <span className="live">Live</span>
      <nav className="tabs">
        <Link href={`/brand/${brand.id}`} className={on === "brand" ? "on" : undefined}>
          Brand: {brand.name}
        </Link>
        <Link href="/organiser" className={on === "organiser" ? "on" : undefined}>
          Organiser
        </Link>
      </nav>
    </div>
  );
}
