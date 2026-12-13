// What the seed writes (hackstage-2026-afr.15), as a pure function: no Firestore, a fixed random seed,
// the same output on every call. scripts/seed.ts checks it with checkSeed and writes it.
import { nextChallenge, POINTS } from "../contract/decide.ts";
import { AGE_BANDS, TIERS } from "../contract/types.ts";
import type {
  AgeBand,
  Attendee,
  Brand,
  Challenge,
  ChallengeKind,
  Completion,
  Counter,
  Hint,
  LeaderboardEntry,
  MyStatuette,
  Position,
  Reward,
  Share,
  Statuette,
  Tier,
} from "../contract/types";

type Numbers = { scans: number; uniqueVisitors: number; completions: Record<Tier, number> };

export type Seed = {
  brands: Record<string, Brand>;
  /** By statuette id, S001 to S100. */
  statuettes: Record<string, Statuette>;
  /** By hint id. */
  hints: Record<string, Hint>;
  /** festival, organiser and each brand id. */
  counters: Record<string, Counter>;
  shares: Share[];
  /** By leaderboard document id; no attendee document behind them. */
  leaderboard: Record<string, LeaderboardEntry>;
  rewards: Record<string, Reward>;
};

/** The festival map's canvas, and the site outline on it. */
const W = 930;
const H = 740;
const SITE = [[85, 190], [140, 148], [300, 160], [450, 168], [560, 192], [690, 198], [770, 232], [800, 262], [800, 690], [772, 712], [100, 712], [82, 690]];

/** Whether a position (percent of the map image) is inside the site outline. */
export function insideSite({ x, y }: Position): boolean {
  const [px, py] = [(x / 100) * W, (y / 100) * H];
  let inside = false;
  for (let i = 0, j = SITE.length - 1; i < SITE.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [SITE[i], SITE[j]];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** id, name, statuettes, scans; the organiser's own last. */
const GROUPS: [string, string, number, number][] = [
  ["coca-cola", "Coca-Cola", 18, 9312],
  ["ursus", "Ursus", 16, 8100],
  ["lidl", "Lidl", 15, 7400],
  ["emag", "eMAG", 15, 7000],
  ["bt", "BT", 14, 6300],
  ["red-bull", "Red Bull", 12, 5400],
  ["organiser", "Nibiru", 10, 4500],
];
const FESTIVAL_VISITORS = 6480;
const PINNED: Record<string, Numbers> = {
  S001: { scans: 742, uniqueVisitors: 431, completions: { bronze: 298, silver: 117, gold: 31 } },
  S002: { scans: 511, uniqueVisitors: 322, completions: { bronze: 214, silver: 84, gold: 22 } },
};
const COCA_COLA = { uniqueVisitors: 4210, completions: { bronze: 3880, silver: 1210, gold: 268 }, sharedVideos: 241, redemptions: 186 };
const AGE_SPLIT = [38, 34, 19, 9];

const NAMES = [
  "Vega", "Orion", "Sirius", "Rigel", "Altair", "Deneb", "Polaris", "Arcturus", "Capella", "Aldebaran",
  "Antares", "Spica", "Procyon", "Castor", "Pollux", "Regulus", "Canopus", "Achernar", "Mira", "Bellatrix",
  "Alnitak", "Mintaka", "Alnilam", "Fomalhaut", "Algol", "Mizar", "Alcor", "Dubhe", "Alioth", "Electra",
  "Maia", "Alcyone", "Shaula", "Hadar", "Mimosa", "Acrux", "Adhara", "Albireo", "Thuban", "Kochab",
  "Europa", "Io", "Ganymede", "Callisto", "Titan", "Enceladus", "Rhea", "Iapetus", "Dione", "Tethys",
  "Mimas", "Hyperion", "Triton", "Nereid", "Charon", "Phobos", "Deimos", "Miranda", "Ariel", "Umbriel",
  "Titania", "Oberon", "Puck", "Proteus", "Amalthea", "Himalia", "Pandora", "Janus", "Phoebe", "Larissa",
  "Voyager", "Apollo", "Gemini", "Pioneer", "Cassini", "Juno", "Kepler", "Hubble", "Rosetta", "Sputnik",
  "Vostok", "Soyuz", "Artemis", "Galileo", "Magellan", "Viking", "Mariner", "Ulysses", "Huygens", "Dawn",
  "Philae", "Chandra", "Spitzer", "Gaia", "Hayabusa", "Skylab", "Lunokhod", "Venera", "Giotto", "Planck",
];
const NICK_A = "luna,orbit,comet,nova,astro,cosmo,star,pixel,solar,neon,echo,zen,sky,moon,rocket,meteor,dust,ion,quasar,pulsar,atom,laser,retro,turbo,halo,flux,vibe,beat,bass,disco".split(",");
const NICK_B = "kid,fan,girl,boy,cat,fox,wolf,owl,bee,ray,jet,pop,wave,drop,glow,dash,loop,byte,zap,spin".split(",");

/** The brand of each pinned statuette: Vega, the stage statuette, is Coca-Cola's and Orion is Red Bull's. */
const PINNED_GROUPS = ["coca-cola", "red-bull"];
/** The videos of Vega's and Orion's Video shares, bundled in the iOS app. */
const VEGA_VIDEO = "coca-cola-nibiru";
const ORION_VIDEO = "red-bull-nibiru";
/** The Instagram accounts of the bronze Follow on Vega and on Orion. */
const COCA_COLA_INSTAGRAM = "cocacola";
const RED_BULL_INSTAGRAM = "redbull";
/** Vega's silver Quiz. */
const VEGA_QUIZ = [
  { question: "In which year was Coca-Cola first served?", options: ["1886", "1923", "1955"], answer: 0 },
  { question: "In which city was Coca-Cola invented?", options: ["New York", "Atlanta", "Chicago"], answer: 1 },
];
/** Orion's silver Quiz. */
const ORION_QUIZ = [
  { question: "In which country was Red Bull founded?", options: ["Germany", "Austria", "Switzerland"], answer: 1 },
  { question: "In which year was the first can of Red Bull sold?", options: ["1987", "1997", "2007"], answer: 0 },
  { question: "What does Red Bull give you, by its slogan?", options: ["Power", "Energy", "Wings"], answer: 2 },
];
const LINES: Record<ChallengeKind, string> = {
  Follow: "Follow the brand on Instagram, then come back and press Verify.",
  Photo: "Take a photo with the astronaut.",
  Quiz: "Answer two questions about the brand.",
  "Try-out": "Try the product at the stand and enter the code.",
  "Video share": "Take a selfie, get your video with the astronaut, and share it.",
};
const OTHER_KINDS: ChallengeKind[] = ["Photo", "Quiz", "Try-out"];

/** extra: what the app needs to run it (a Video share's video, a Follow's account, a Quiz's questions); without it the app shows no Start. */
const challenge = (
  kind: ChallengeKind,
  brandName: string,
  released: boolean,
  extra: Partial<Pick<Challenge, "video" | "instagram" | "quiz">> = {},
): Challenge => ({
  kind,
  title: {
    Follow: `Follow ${brandName} on Instagram`,
    Photo: "Photo with the astronaut",
    Quiz: `${brandName} quiz`,
    "Try-out": "Try it at the stand",
    "Video share": "Your video with the astronaut",
  }[kind],
  line: LINES[kind],
  released,
  video: extra.video ?? null,
  instagram: extra.instagram ?? null,
  quiz: extra.quiz ?? null,
});

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const round2 = (n: number) => Math.round(n * 100) / 100;
const byTier = (f: (tier: Tier) => number): Record<Tier, number> => ({ bronze: f("bronze"), silver: f("silver"), gold: f("gold") });
const GROUP_NAME = Object.fromEntries(GROUPS.map(([id, name]) => [id, name]));

/** total split into integers in proportion to weights, adding up to total exactly (largest remainder). */
function apportion(total: number, weights: number[]): number[] {
  const whole = sum(weights);
  if (whole === 0) return weights.map(() => 0);
  const exact = weights.map((w) => (total * w) / whole);
  const out = exact.map(Math.floor);
  let rest = total - sum(out);
  for (const i of exact.map((e, i) => i).sort((a, b) => exact[b] - out[b] - (exact[a] - out[a]))) if (rest-- > 0) out[i]++;
  return out;
}

function ageSplit(visitors: number, weights: number[]): Record<AgeBand, number> {
  const [a, b, c, d] = apportion(visitors, weights);
  return { "18-24": a, "25-34": b, "35-44": c, "45+": d };
}

/** The leaderboard's shape: points earned at a rank (0 is the top), interpolated geometrically between these. */
const BOARD: [number, number][] = [[0, 9000], [19, 5000], [1300, 950], [2150, 450], [2999, 100]];

export function generateSeed(now: Date): Seed {
  // Park-Miller, seed 7, as the scatter in prototypes/ios-screens.html (function reset): the same first 100 positions.
  let state = 7;
  const rnd = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const jitter = (ratio: number) => ratio - 0.04 + 0.08 * rnd();

  // Positions: Vega and Orion pinned, the other 98 scattered inside the site outline; each hint circle off-centre.
  const spots = NAMES.map((_, i) => {
    let p: Position = i === 0 ? { x: 31, y: 65 } : { x: 57, y: 33 };
    if (i > 1)
      do {
        p = { x: 10 + rnd() * 78, y: 20 + rnd() * 77 };
      } while (!insideSite(p));
    const [a, d] = [rnd() * 6.283, rnd() * 1.8];
    return { position: { x: round2(p.x), y: round2(p.y) }, hint: { x: round2(p.x + Math.cos(a) * d), y: round2(p.y + (Math.sin(a) * d * W) / H) } };
  });

  // Allocation: S001 is Coca-Cola's and S002 Red Bull's, the other 98 shuffled over the brands and the organiser.
  const slots = GROUPS.flatMap(([id, , count]) => Array<string>(count - PINNED_GROUPS.filter((group) => group === id).length).fill(id));
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  const groupOf = [...PINNED_GROUPS, ...slots];

  // Challenges: per group, the k-th statuette releases bronze only, then silver too, then gold too, in turn.
  const released = new Map<string, number>();
  const statuettes: Record<string, Statuette> = {};
  const hints: Record<string, Hint> = {};
  NAMES.forEach((name, i) => {
    const id = `S${String(i + 1).padStart(3, "0")}`;
    const group = groupOf[i];
    const brandName = GROUP_NAME[group];
    let hintId = "";
    while (!hintId || hints[hintId]) hintId = Array.from({ length: 6 }, () => pick([..."abcdefghijkmnpqrstuvwxyz23456789"])).join("");
    hints[hintId] = spots[i].hint;
    let challenges: Record<Tier, Challenge>;
    if (i === 0)
      challenges = {
        bronze: challenge("Follow", brandName, true, { instagram: COCA_COLA_INSTAGRAM }),
        silver: challenge("Quiz", brandName, true, { quiz: VEGA_QUIZ }),
        gold: challenge("Video share", brandName, true, { video: VEGA_VIDEO }),
      };
    else if (i === 1)
      challenges = {
        bronze: challenge("Follow", brandName, true, { instagram: RED_BULL_INSTAGRAM }),
        silver: { ...challenge("Quiz", brandName, true, { quiz: ORION_QUIZ }), line: "Answer three questions about the brand." },
        gold: challenge("Video share", brandName, true, { video: ORION_VIDEO }),
      };
    else {
      const k = released.get(group) ?? 0;
      released.set(group, k + 1);
      const start = Math.floor(rnd() * 3);
      const [bronze, silver, third] = [0, 1, 2].map((n) => OTHER_KINDS[(start + n) % 3]);
      challenges = {
        bronze: challenge(bronze, brandName, true),
        silver: challenge(silver, brandName, k % 3 >= 1),
        gold: k % 3 === 2 ? challenge("Video share", brandName, true) : challenge(third, brandName, false),
      };
    }
    statuettes[id] = { name, brandId: group === "organiser" ? null : group, position: spots[i].position, hintId, challenges };
  });

  // Counters: each group's totals apportioned over its statuettes; Coca-Cola, Vega and Orion pinned.
  const counters: Record<string, Counter> = {};
  for (const [group, , , scans] of GROUPS) {
    const ids = Object.keys(statuettes).filter((id) => (statuettes[id].brandId ?? "organiser") === group);
    const free = ids.filter((id) => !PINNED[id]);
    const pinned = ids.filter((id) => PINNED[id]).map((id) => PINNED[id]);
    const cola = group === "coca-cola" ? COCA_COLA : null;

    const freeScans = apportion(scans - sum(pinned.map((n) => n.scans)), free.map(() => 0.5 + rnd()));
    const freeVisitors = freeScans.map((n) => Math.round(n * jitter(0.62)));
    const completions = (tier: Tier, base: number[], ratio: number) => {
      const open = base.map((n, k) => (statuettes[free[k]].challenges[tier].released ? n : 0));
      return cola
        ? apportion(cola.completions[tier] - sum(pinned.map((n) => n.completions[tier])), open)
        : open.map((n) => Math.round(n * jitter(ratio)));
    };
    const bronze = completions("bronze", freeVisitors, 0.7);
    const silver = completions("silver", bronze, 0.4);
    const gold = completions("gold", silver, 0.3);

    const perStatuette: Record<string, Numbers> = {};
    for (const id of ids) {
      const k = free.indexOf(id);
      perStatuette[id] = PINNED[id] ?? {
        scans: freeScans[k],
        uniqueVisitors: freeVisitors[k],
        completions: { bronze: bronze[k], silver: silver[k], gold: gold[k] },
      };
    }
    const all = Object.values(perStatuette);
    const done = byTier((tier) => sum(all.map((n) => n.completions[tier])));
    const visitors = cola?.uniqueVisitors ?? Math.round(scans * (0.42 + 0.06 * rnd()));
    counters[group] = {
      scans: sum(all.map((n) => n.scans)),
      uniqueVisitors: visitors,
      completions: done,
      sharedVideos: cola?.sharedVideos ?? Math.round(done.gold * (0.85 + 0.1 * rnd())),
      pointsGivenOut: sum(TIERS.map((tier) => POINTS[tier] * done[tier])),
      visitorsByAgeBand: ageSplit(visitors, AGE_SPLIT.map((p) => p + (rnd() - 0.5) * 4)),
      statuettes: perStatuette,
      ...(group === "organiser" ? {} : { redemptions: cola?.redemptions ?? (group === "ursus" ? Math.round(300 + rnd() * 100) : 0) }),
    };
  }

  // Shares: the 20 newest per brand, gold, on its statuettes with a released Video share, counted back from now.
  const shares: Share[] = [];
  for (const [brandId] of GROUPS.filter(([id]) => id !== "organiser")) {
    const counter = counters[brandId];
    const golds = Object.entries(counter.statuettes ?? {}).filter(([id]) => statuettes[id].challenges.gold.released);
    let minutesAgo = 0;
    for (let n = 0; n < 20; n++) {
      minutesAgo += 2 + rnd() * 13;
      shares.push({
        statuetteId: weighted(golds.map(([id]) => id), golds.map(([, s]) => s.completions.gold), rnd()),
        brandId,
        tier: "gold",
        at: new Date(now.getTime() - Math.round(minutesAgo * 60_000)),
        ageBand: weighted(AGE_BANDS, AGE_BANDS.map((band) => counter.visitorsByAgeBand[band]), rnd()),
        network: rnd() < 0.6 ? "instagram" : "tiktok",
      });
    }
  }

  // Leaderboard: 3,000 generated nicknames on a fixed curve, a little jitter, in steps of 50.
  const nicknames = new Set<string>();
  while (nicknames.size < 3000) {
    const [a, b] = [pick(NICK_A), pick(NICK_B)];
    nicknames.add(rnd() < 0.35 ? `${a}_${b}` : `${a}${b}${10 + Math.floor(rnd() * 90)}`);
  }
  const points = [...nicknames].map((_, rank) => {
    const s = BOARD.findIndex(([r]) => r >= rank);
    const [[r0, p0], [r1, p1]] = s === 0 ? [BOARD[0], BOARD[0]] : [BOARD[s - 1], BOARD[s]];
    const curve = r1 === r0 ? p0 : p0 * (p1 / p0) ** ((rank - r0) / (r1 - r0));
    return Math.max(50, Math.round((curve * jitter(1)) / 50) * 50);
  });
  points.sort((a, b) => b - a);
  const leaderboard: Record<string, LeaderboardEntry> = {};
  [...nicknames].forEach((nickname, i) => (leaderboard[`seed-${String(i + 1).padStart(4, "0")}`] = { nickname, pointsEarned: points[i] }));

  // The festival: the sums of the groups; its own unique visitors; points given out is the leaderboard's sum.
  const groups = GROUPS.map(([id]) => counters[id]);
  counters.festival = {
    scans: sum(groups.map((c) => c.scans)),
    uniqueVisitors: FESTIVAL_VISITORS,
    completions: byTier((tier) => sum(groups.map((c) => c.completions[tier]))),
    sharedVideos: sum(groups.map((c) => c.sharedVideos)),
    pointsGivenOut: sum(points),
    visitorsByAgeBand: ageSplit(FESTIVAL_VISITORS, AGE_SPLIT),
  };

  return {
    brands: Object.fromEntries(GROUPS.filter(([id]) => id !== "organiser").map(([id, name]) => [id, { name }])),
    statuettes,
    hints,
    counters,
    shares,
    leaderboard,
    rewards: {
      drink: { name: "A drink", price: 300, brandId: "ursus", offeredBy: "Ursus" },
      merch: { name: "Festival merch", price: 800, brandId: "coca-cola", offeredBy: "Coca-Cola" },
      backstage: { name: "Backstage upgrade", price: 2000, brandId: null, offeredBy: "Nibiru" },
    },
  };
}

/** The item whose share of the weights' running total holds r (0 to 1). */
function weighted<T>(items: T[], weights: number[], r: number): T {
  let left = r * sum(weights);
  return items.find((_, i) => (left -= weights[i]) < 0) ?? items[items.length - 1];
}

/** Rank on the seeded leaderboard with these points earned: 1 + the entries with more. */
export const rankFor = (seed: Seed, points: number) =>
  1 + Object.values(seed.leaderboard).filter((entry) => entry.pointsEarned > points).length;

/** The demo attendee's documents: silver on Vega with its gold Video share next, bronze on Orion with its silver Quiz next, 450 points. */
export function demoDocuments(seed: Seed, attendeeId: string, nickname: string, now: Date) {
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);
  const vega = seed.statuettes.S001;
  const orion = seed.statuettes.S002;
  const done = (statuetteId: string, tier: Tier, at: Date) => {
    const { kind, title, video } = seed.statuettes[statuetteId].challenges[tier];
    return { tier, kind, title, video, at };
  };
  const mine = (statuetteId: string, tier: Tier, completed: MyStatuette["completed"], scans: number): MyStatuette => {
    const s = seed.statuettes[statuetteId];
    return {
      statuetteId,
      hintId: s.hintId,
      name: s.name,
      brandId: s.brandId,
      brandName: s.brandId ? seed.brands[s.brandId].name : "Nibiru",
      tier,
      completed,
      next: nextChallenge(s, tier),
      position: s.position,
      scans,
    };
  };
  const statuettes = {
    S001: mine("S001", "silver", [done("S001", "bronze", hoursAgo(27)), done("S001", "silver", hoursAgo(23))], 3),
    S002: mine("S002", "bronze", [done("S002", "bronze", hoursAgo(6))], 1),
  };
  const completions: Record<string, Completion> = {};
  for (const [statuetteId, my] of Object.entries(statuettes))
    for (const { tier, kind, at } of my.completed)
      completions[`${attendeeId}_${statuetteId}_${tier}`] = { attendeeId, statuetteId, brandId: my.brandId, tier, kind, at, points: POINTS[tier] };
  const pointsEarned = sum(Object.values(completions).map((c) => c.points));
  const attendee: Required<Omit<Attendee, "nickname" | "ageBand">> = {
    balance: pointsEarned,
    pointsEarned,
    claimed: 2,
    scans: sum(Object.values(statuettes).map((s) => s.scans)),
    brandsScanned: [vega.brandId ?? "organiser", orion.brandId ?? "organiser"].filter((id, i, all) => all.indexOf(id) === i),
  };
  return { attendee, statuettes, completions, leaderboard: { nickname, pointsEarned } satisfies LeaderboardEntry };
}

/** The numbers the seed must hold before it writes (hackstage-2026-afr.15); an empty list when all hold. */
export function checkSeed(seed: Seed): string[] {
  const errors: string[] = [];
  const expect = (ok: boolean, what: string) => {
    if (!ok) errors.push(what);
  };
  const { festival, ...groups } = seed.counters;
  const all = Object.entries(groups);
  const visitorsWithin = (what: string, visitors: number, parts: number[]) =>
    expect(visitors >= Math.max(...parts) && visitors <= sum(parts), `${what}: unique visitors outside its parts' range`);

  expect(festival.scans === sum(all.map(([, c]) => c.scans)), "festival: scans are not the sum of the brands and the organiser's own");
  for (const tier of TIERS)
    expect(festival.completions[tier] === sum(all.map(([, c]) => c.completions[tier])), `festival: ${tier} completions are not the sum`);
  expect(festival.sharedVideos === sum(all.map(([, c]) => c.sharedVideos)), "festival: shared videos are not the sum");
  const given = sum(all.map(([, c]) => c.pointsGivenOut));
  expect(festival.pointsGivenOut > given && festival.pointsGivenOut <= given * 1.1, "festival: points given out not a few percent above the brands'");
  expect(festival.pointsGivenOut === sum(Object.values(seed.leaderboard).map((e) => e.pointsEarned)), "festival: points given out is not the leaderboard's sum");
  visitorsWithin("festival", festival.uniqueVisitors, all.map(([, c]) => c.uniqueVisitors));

  for (const [id, c] of [...all, ["festival", festival] as const]) {
    expect(c.completions.silver <= c.completions.bronze && c.completions.gold <= c.completions.silver, `${id}: tiers out of order`);
    expect(c.uniqueVisitors <= c.scans, `${id}: more unique visitors than scans`);
    expect(sum(Object.values(c.visitorsByAgeBand)) === c.uniqueVisitors, `${id}: age bands do not add up to unique visitors`);
    expect(c.sharedVideos <= c.completions.gold, `${id}: more shared videos than gold completions`);
  }

  for (const [group, c] of all) {
    const own = Object.entries(c.statuettes ?? {});
    expect(own.every(([id]) => seed.statuettes[id] && (seed.statuettes[id].brandId ?? "organiser") === group), `${group}: holds another's statuette`);
    expect(c.scans === sum(own.map(([, s]) => s.scans)), `${group}: scans are not the sum of its statuettes`);
    for (const tier of TIERS)
      expect(c.completions[tier] === sum(own.map(([, s]) => s.completions[tier])), `${group}: ${tier} completions are not the sum of its statuettes`);
    visitorsWithin(group, c.uniqueVisitors, own.map(([, s]) => s.uniqueVisitors));
    expect(c.pointsGivenOut === sum(TIERS.map((tier) => POINTS[tier] * c.completions[tier])), `${group}: points given out is not 100, 250 and 500 times its completions`);
    for (const [id, s] of own) {
      const { completions: done } = s;
      expect(done.bronze <= s.uniqueVisitors && done.silver <= done.bronze && done.gold <= done.silver, `${id}: completions out of order`);
      expect(s.uniqueVisitors <= s.scans, `${id}: more unique visitors than scans`);
      for (const tier of TIERS) expect(seed.statuettes[id].challenges[tier].released || done[tier] === 0, `${id}: completions on an unreleased ${tier}`);
    }
  }
  expect(sum(all.map(([, c]) => Object.keys(c.statuettes ?? {}).length)) === Object.keys(seed.statuettes).length, "a statuette is in no counter or in two");

  for (const [id, s] of Object.entries(seed.statuettes)) {
    expect(insideSite(s.position), `${id}: outside the site outline`);
    expect(s.challenges.bronze.released, `${id}: bronze not released`);
    expect(s.challenges.bronze.kind !== "Video share" && s.challenges.silver.kind !== "Video share", `${id}: a Video share below gold`);
  }
  for (const share of seed.shares) {
    const gold = seed.statuettes[share.statuetteId].challenges.gold;
    expect(share.brandId === seed.statuettes[share.statuetteId].brandId && gold.released && gold.kind === "Video share", `share on ${share.statuetteId}: no released gold Video share of its brand`);
  }
  for (const [id, c] of all)
    expect(seed.shares.filter((share) => (share.brandId ?? "organiser") === id).length <= c.sharedVideos, `${id}: more share rows than shared videos`);
  return errors;
}
