import { expect, test } from "vitest";
import { decideComplete, decideScan, decideVerifyShare } from "../contract/decide.ts";
import { checkSeed, demoDocuments, generateSeed, insideSite, rankFor } from "./seed-data.ts";

const now = new Date("2026-12-12T20:00:00.000Z");
const seed = generateSeed(now);
const { festival, organiser, "coca-cola": cola } = seed.counters;

test("every check of the seed resolution holds", () => {
  expect(checkSeed(seed)).toEqual([]);
});

test("the checks catch a number that does not add up", () => {
  const broken = generateSeed(now);
  broken.counters.lidl.scans += 1;
  broken.counters.bt.completions.gold = broken.counters.bt.completions.silver + 1;
  expect(checkSeed(broken)).toEqual(
    expect.arrayContaining(["festival: scans are not the sum of the brands and the organiser's own", "bt: tiers out of order"]),
  );
});

test("the festival and Coca-Cola carry the decided numbers", () => {
  expect(festival.scans).toBe(48_012);
  expect(festival.uniqueVisitors).toBe(6_480);
  expect(cola).toMatchObject({
    scans: 9_312,
    uniqueVisitors: 4_210,
    completions: { bronze: 3_880, silver: 1_210, gold: 268 },
    sharedVideos: 241,
    pointsGivenOut: 824_500,
    redemptions: 186,
  });
  expect(Object.fromEntries(Object.entries(seed.counters).map(([id, c]) => [id, c.scans]))).toMatchObject({
    ursus: 8_100,
    lidl: 7_400,
    emag: 7_000,
    bt: 6_300,
    "red-bull": 5_400,
    organiser: 4_500,
  });
  expect(organiser).not.toHaveProperty("redemptions");
  expect(seed.counters.ursus.redemptions).toBeGreaterThan(0);
  for (const id of ["lidl", "emag", "bt", "red-bull"]) expect(seed.counters[id].redemptions).toBe(0);
});

test("Vega and Orion carry the pinned numbers, positions and challenges", () => {
  expect(cola.statuettes?.S001).toEqual({ scans: 742, uniqueVisitors: 431, completions: { bronze: 298, silver: 117, gold: 31 } });
  expect(seed.counters["red-bull"].statuettes?.S002).toEqual({ scans: 511, uniqueVisitors: 322, completions: { bronze: 214, silver: 84, gold: 22 } });
  const { S001: vega, S002: orion } = seed.statuettes;
  expect(vega).toMatchObject({ name: "Vega", brandId: "coca-cola", position: { x: 31, y: 65 } });
  expect(orion).toMatchObject({ name: "Orion", brandId: "red-bull", position: { x: 57, y: 33 } });
  expect([vega.challenges.bronze, vega.challenges.silver, vega.challenges.gold].map((c) => [c.kind, c.released])).toEqual([
    ["Follow", true],
    ["Quiz", true],
    ["Video share", true],
  ]);
  expect([orion.challenges.bronze, orion.challenges.silver, orion.challenges.gold].map((c) => [c.kind, c.released])).toEqual([
    ["Follow", true],
    ["Quiz", true],
    ["Video share", true],
  ]);
  // What the app needs to run a Follow, a Quiz and a Video share: only Vega and Orion have it, each its brand's.
  const having = (field: "instagram" | "quiz" | "video") => Object.entries(seed.statuettes).filter(([, s]) => Object.values(s.challenges).some((c) => c[field])).map(([id]) => id);
  for (const field of ["instagram", "quiz", "video"] as const) expect(having(field)).toEqual(["S001", "S002"]);
  expect([vega, orion].map((s) => [s.challenges.bronze.instagram, s.challenges.silver.quiz?.length, s.challenges.gold.video])).toEqual([
    ["cocacola", 2, "coca-cola-nibiru"],
    ["redbull", 3, "red-bull-nibiru"],
  ]);
  expect([vega, orion].map((s) => [s.challenges.bronze.title, s.challenges.silver.title, s.challenges.silver.line])).toEqual([
    ["Follow Coca-Cola on Instagram", "Coca-Cola quiz", "Answer two questions about the brand."],
    ["Follow Red Bull on Instagram", "Red Bull quiz", "Answer three questions about the brand."],
  ]);
});

test("a new account goes through Orion: the Follow, the three-question quiz, then the Video share", () => {
  const { S002: orion } = seed.statuettes;
  const id = { attendeeId: "new", statuetteId: "S002", at: now };
  const scan = decideScan({ statuette: orion, brand: seed.brands["red-bull"], attendee: { nickname: "new", ageBand: "18-24" }, myStatuette: null }, id);
  if (scan.status !== 200) throw new Error("scan failed");
  expect(scan.answer.statuette).toMatchObject({ brandName: "Red Bull", next: { tier: "bronze", kind: "Follow", instagram: "redbull" } });
  expect(Object.keys(scan.write.counters)).toEqual(["red-bull", "festival"]);

  let state = { statuette: orion, attendee: { nickname: "new", ageBand: "18-24" as const, ...scan.write.attendee }, myStatuette: scan.write.myStatuette };
  const completed = (decision: ReturnType<typeof decideComplete>) => {
    if (decision.status !== 200 || !decision.write) throw new Error(`expected a completion, got ${JSON.stringify(decision.answer)}`);
    state = { ...state, attendee: { ...state.attendee, ...decision.write.attendee }, myStatuette: decision.write.myStatuette };
    return decision.answer;
  };
  expect(completed(decideComplete(state, { ...id, answers: null }))).toMatchObject({ tier: "bronze", balance: 100 });
  expect(state.myStatuette.next?.quiz?.map((q) => q.options.length)).toEqual([3, 3, 3]);

  const answers = (orion.challenges.silver.quiz ?? []).map((q) => q.answer);
  expect(decideComplete(state, { ...id, answers: answers.slice(0, 2) }).status).toBe(409);
  expect(completed(decideComplete(state, { ...id, answers }))).toMatchObject({ tier: "silver", balance: 350 });
  expect(state.myStatuette.next).toMatchObject({ tier: "gold", kind: "Video share", video: "red-bull-nibiru" });
  expect(completed(decideVerifyShare(state, { ...id, network: "instagram" }))).toMatchObject({ tier: "gold", balance: 850 });
});

test("100 statuettes with the decided allocation, each inside the site outline, its hint circle around it", () => {
  const ids = Object.keys(seed.statuettes);
  expect(ids).toHaveLength(100);
  expect(ids[0]).toBe("S001");
  expect(ids[99]).toBe("S100");
  const count: Record<string, number> = {};
  for (const s of Object.values(seed.statuettes)) count[s.brandId ?? "organiser"] = (count[s.brandId ?? "organiser"] ?? 0) + 1;
  expect(count).toEqual({ "coca-cola": 18, ursus: 16, lidl: 15, emag: 15, bt: 14, "red-bull": 12, organiser: 10 });
  expect(new Set(Object.values(seed.statuettes).map((s) => s.name)).size).toBe(100);
  for (const [id, s] of Object.entries(seed.statuettes)) {
    expect(insideSite(s.position)).toBe(true);
    expect(s.hintId).not.toBe(id);
    // The hint circle is 6 % of the map's width across (930 x 740 canvas); its centre is off by less than its radius.
    const hint = seed.hints[s.hintId];
    expect(Math.hypot(((hint.x - s.position.x) * 930) / 100, ((hint.y - s.position.y) * 740) / 100)).toBeLessThan(0.03 * 930);
  }
  expect(Object.keys(seed.hints)).toHaveLength(100);
  expect(insideSite({ x: 5, y: 5 })).toBe(false);
});

test("a Video share only at gold, and about a third of the statuettes at each release", () => {
  const statuettes = Object.values(seed.statuettes);
  for (const s of statuettes) {
    expect([s.challenges.bronze.kind, s.challenges.silver.kind]).not.toContain("Video share");
    expect(s.challenges.bronze.released).toBe(true);
    if (s.challenges.gold.released) expect(s.challenges.silver.released).toBe(true);
  }
  const silverOnly = statuettes.filter((s) => s.challenges.silver.released && !s.challenges.gold.released).length;
  const gold = statuettes.filter((s) => s.challenges.gold.released).length;
  expect(silverOnly).toBeGreaterThan(25);
  expect(gold).toBeGreaterThan(25);
});

test("20 share rows per brand, newest first, before the seed's moment", () => {
  for (const brandId of Object.keys(seed.brands)) {
    const rows = seed.shares.filter((share) => share.brandId === brandId);
    expect(rows).toHaveLength(20);
    expect(rows.every((row, i) => row.tier === "gold" && row.at < now && (i === 0 || row.at < rows[i - 1].at))).toBe(true);
  }
  expect(seed.shares.filter((share) => share.brandId === null)).toEqual([]);
});

test("3,000 leaderboard entries; the demo attendee's two ranks are about #2,150 and #1,300", () => {
  const entries = Object.values(seed.leaderboard);
  expect(entries).toHaveLength(3000);
  expect(new Set(entries.map((e) => e.nickname)).size).toBe(3000);
  expect(entries.every((e) => e.nickname.length >= 1 && e.nickname.length <= 16)).toBe(true);
  expect(entries[0].pointsEarned).toBeGreaterThan(8000);
  expect(entries[19].pointsEarned).toBeGreaterThan(4500);
  expect(rankFor(seed, 450)).toBeGreaterThan(1950);
  expect(rankFor(seed, 450)).toBeLessThan(2350);
  expect(rankFor(seed, 950)).toBeGreaterThan(1150);
  expect(rankFor(seed, 950)).toBeLessThan(1450);
});

test("the rewards", () => {
  expect(Object.values(seed.rewards)).toEqual([
    { name: "A drink", price: 300, brandId: "ursus", offeredBy: "Ursus" },
    { name: "Festival merch", price: 800, brandId: "coca-cola", offeredBy: "Coca-Cola" },
    { name: "Backstage upgrade", price: 2000, brandId: null, offeredBy: "Nibiru" },
  ]);
});

test("two calls give identical output", () => {
  expect(generateSeed(now)).toEqual(seed);
});

test("the demo attendee is at 450 points, silver on Vega and bronze on Orion with its quiz next, and the stage scan goes as planned", () => {
  const demo = demoDocuments(seed, "stage-phone", "nova", now);
  expect(demo.attendee).toEqual({ balance: 450, pointsEarned: 450, claimed: 2, scans: 4, brandsScanned: ["coca-cola", "red-bull"] });
  expect(demo.leaderboard).toEqual({ nickname: "nova", pointsEarned: 450 });
  expect(Object.keys(demo.completions)).toEqual(["stage-phone_S001_bronze", "stage-phone_S001_silver", "stage-phone_S002_bronze"]);
  expect(demo.statuettes.S001).toMatchObject({ tier: "silver", position: { x: 31, y: 65 }, next: { tier: "gold", kind: "Video share", points: 500, video: "coca-cola-nibiru" } });
  expect(demo.statuettes.S002).toMatchObject({ brandName: "Red Bull", tier: "bronze", next: { tier: "silver", kind: "Quiz", points: 250 }, position: { x: 57, y: 33 } });
  expect(demo.statuettes.S002.next?.quiz).toHaveLength(3);

  // The stage scan: scans +1, unique visitors unmoved; then the gold Video share.
  const attendee = { nickname: "nova", ageBand: "25-34" as const, ...demo.attendee };
  const scan = decideScan(
    { statuette: seed.statuettes.S001, brand: seed.brands["coca-cola"], attendee, myStatuette: demo.statuettes.S001 },
    { attendeeId: "stage-phone", statuetteId: "S001", at: now },
  );
  expect(scan.status === 200 && scan.write.counters).toEqual({
    "coca-cola": { scans: 1, "statuettes.S001.scans": 1 },
    festival: { scans: 1 },
  });
  const verify = decideVerifyShare(
    { statuette: seed.statuettes.S001, attendee, myStatuette: demo.statuettes.S001 },
    { attendeeId: "stage-phone", statuetteId: "S001", network: "instagram", at: now },
  );
  expect(verify.status === 200 && verify.answer).toMatchObject({ tier: "gold", pointsAdded: 500, pointsEarned: 950 });
});
