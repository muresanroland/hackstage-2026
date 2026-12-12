"use client";

// The pieces both dashboards are built from, after prototypes/dashboards.html (hackstage-2026-afr.11, look hackstage-2026-bfp).
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { AGE_BANDS, TIERS, type Counter, type Position, type Tier } from "@/contract/types";
import { glowSize, placeLabels, type LabelPlace } from "@/lib/map";
import { fitView, fitWidth, moveBy, zoomAt, type Box, type View } from "@/lib/map-view";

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

/**
 * The festival map with each statuette's glow, stronger with more scans and smaller the more statuettes it shows, and
 * its scan count unless quiet, placed around its dot so it overlaps no other count where there is room (`lib/map.ts`).
 * full: the whole image, for zooming in. zoom: the modal's zoom, which shrinks the counts by as much.
 */
export function FestivalMap({ spots, full, zoom = 1 }: { spots: Spot[]; full?: boolean; zoom?: number }) {
  const max = Math.max(1, ...spots.map((spot) => spot.scans));
  const labelled = spots.filter((spot) => !spot.quiet);
  const places = new Map(placeLabels(labelled, 1 / zoom).map((place, i) => [labelled[i].id, place]));
  return (
    <div className="map">
      <Image src="/festival-map.png" alt="Nibiru site" fill sizes="40vw" priority unoptimized={full} />
      {/* Every glow first, then every dot and count, so no glow washes over another statuette's count. */}
      {spots.map((spot) => (
        <MapSpot key={`glow-${spot.id}`} spot={spot}>
          <Glow strength={spot.scans / max} size={glowSize(spot.scans / max, spots.length)} />
        </MapSpot>
      ))}
      {spots.map((spot) => (
        <MapSpot key={`dot-${spot.id}`} spot={spot}>
          <u />
          <Count spot={spot} place={places.get(spot.id)} />
        </MapSpot>
      ))}
    </div>
  );
}

const heat = (t: number, a: number) => `rgba(255,79,176,${(a * (0.45 + 0.55 * t)).toFixed(2)})`;

/** One layer of a statuette on the map, at its position; it flashes when its scans change. */
function MapSpot({ spot, children }: { spot: Spot; children: ReactNode }) {
  const changes = useChanges(spot.scans);
  return (
    <div
      key={changes}
      className={changes ? "st flash" : "st"}
      style={{ left: `${spot.position.x}%`, top: `${spot.position.y}%` }}
    >
      {children}
    </div>
  );
}

function Glow({ strength: t, size }: { strength: number; size: number }) {
  return (
    <i
      style={{
        width: `${size}cqw`,
        height: `${size}cqw`,
        background: `radial-gradient(circle,${heat(t, 0.9)} 0%,${heat(t, 0.4)} 38%,transparent 70%)`,
      }}
    />
  );
}

/** The scan count over the name, around the dot at place; none when quiet (no place). */
function Count({ spot, place }: { spot: Spot; place?: LabelPlace }) {
  if (!place) return null;
  return (
    <span className={place === "below" ? undefined : place}>
      <b>{fmt(spot.scans)}</b>
      {spot.name}
    </span>
  );
}

declare module "react" {
  interface CSSProperties {
    /** The modal map's zoom: counts and labels scale by 1 / --k to keep their size. */
    "--k"?: number;
  }
}

/** In the modal, quiet statuettes show their count too from this zoom on. */
const ALL_COUNTS_ZOOM = 2;

/** The map card's map: a click opens it in a large modal (title) that zooms and drags. */
export function ZoomableMap({ spots, title }: { spots: Spot[]; title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="zoomable" onClick={() => setOpen(true)}>
        <FestivalMap spots={spots} />
        <button type="button" className="open">
          Open map
        </button>
      </div>
      {open && <MapModal spots={spots} title={title} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The modal: scroll or pinch to zoom, double-click to zoom in, drag to move; +, -, Fit, Close and Esc (native dialog). */
function MapModal({ spots, title, onClose }: { spots: Spot[]; title: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [{ view, anim }, setState] = useState({ view: { x: 0, y: 0, k: 1 }, anim: false });
  const move = (next: (view: View, box: Box) => View, anim = false) => {
    if (box) setState((s) => ({ view: next(s.view, box), anim }));
  };
  const zoomMid = (f: number) => move((v, b) => zoomAt(v, b, b.w / 2, b.h / 2, f), true);

  useEffect(() => dialog.current?.showModal(), []);

  // Fits the map again whenever the viewport changes size, as on opening.
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const b = { w: el.clientWidth, h: el.clientHeight };
      setBox(b);
      setState({ view: fitView(b), anim: false });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // React's wheel listener is passive: this one must stop the page from scrolling. Pinch arrives as ctrl + wheel.
  useEffect(() => {
    const el = viewport.current;
    if (!el || !box) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0018));
      setState((s) => ({ view: zoomAt(s.view, box, e.clientX - r.left, e.clientY - r.top, f), anim: false }));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [box]);

  const at = (e: ReactMouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };

  return (
    <dialog ref={dialog} className="modal" aria-label={title} onClose={onClose}>
      <div className="mhead">
        <b>{title}</b>
        <span className="note">Scroll or pinch to zoom, double-click to zoom in, drag to move</span>
        <button type="button" className="ctl" aria-label="Zoom in" onClick={() => zoomMid(1.6)}>
          +
        </button>
        <button type="button" className="ctl" aria-label="Zoom out" onClick={() => zoomMid(1 / 1.6)}>
          &minus;
        </button>
        <button type="button" className="ctl" onClick={() => move((_, b) => fitView(b))}>
          Fit
        </button>
        <button type="button" className="ctl" onClick={onClose}>
          Close<kbd>Esc</kbd>
        </button>
      </div>
      <div
        ref={viewport}
        className="mview"
        onDoubleClick={(e) => {
          const [x, y] = at(e);
          move((v, b) => zoomAt(v, b, x, y, e.shiftKey ? 0.5 : 2), true);
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          const from = drag.current;
          if (!from) return;
          drag.current = { x: e.clientX, y: e.clientY };
          move((v, b) => moveBy(v, b, e.clientX - from.x, e.clientY - from.y));
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        {box && (
          <div
            className="minner"
            style={{
              width: fitWidth(box),
              transform: `translate(${view.x}px,${view.y}px) scale(${view.k})`,
              transition: anim ? "transform .25s var(--ease)" : "none",
              "--k": view.k,
            }}
          >
            <FestivalMap spots={spots.map((s) => ({ ...s, quiet: s.quiet && view.k < ALL_COUNTS_ZOOM }))} full zoom={view.k} />
          </div>
        )}
      </div>
    </dialog>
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

/** The header: "Nibiru Hunt" links home, then the "Brand / Organiser" tabs; children go after the title (the brand's logo or name). */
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
        <Link href="/">Nibiru Hunt</Link>
        <small>{sub}</small>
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
