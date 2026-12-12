import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { decideScan, decideVerifyShare } from "./decide";
import type { Attendee, Challenge, ErrorAnswer, MyStatuette, ScanAnswer, Statuette, VerifyShareAnswer } from "./types";

const at = new Date("2026-12-12T19:30:00.000Z");
const photo: Challenge = { kind: "Photo", title: "Photo with the astronaut", line: "Take a photo with the astronaut.", released: true, video: null };
const video: Challenge = {
  kind: "Video share",
  title: "Your video with the astronaut",
  line: "Take a selfie, get your video with the astronaut, and share it.",
  released: true,
  video: "coca-cola-nibiru",
};

// The stage statuette and the demo attendee, as the seed leaves them (hackstage-2026-afr.15).
const vega: Statuette = {
  name: "Vega",
  brandId: "coca-cola",
  position: { x: 31, y: 65 },
  hintId: "h7k2q9",
  challenges: {
    bronze: photo,
    silver: { kind: "Quiz", title: "Coca-Cola quiz", line: "Answer three questions about the brand.", released: true, video: null },
    gold: video,
  },
};
const orion: Statuette = {
  name: "Orion",
  brandId: "coca-cola",
  position: { x: 57, y: 33 },
  hintId: "h3m8x1",
  challenges: {
    bronze: photo,
    silver: { kind: "Try-out", title: "Try it at the stand", line: "Try the product at the stand and enter the code.", released: false, video: null },
    gold: { kind: "Quiz", title: "Coca-Cola quiz", line: "Answer three questions about the brand.", released: false, video: null },
  },
};
const demo: Attendee = { nickname: "stage_demo", ageBand: "25-34", balance: 450, pointsEarned: 450, claimed: 2, scans: 3, brandsScanned: ["coca-cola"] };
const myVega: MyStatuette = {
  statuetteId: "S001",
  hintId: "h7k2q9",
  name: "Vega",
  brandId: "coca-cola",
  brandName: "Coca-Cola",
  tier: "silver",
  completed: [
    { tier: "bronze", kind: "Photo", title: photo.title, video: null, at: new Date("2026-12-12T14:05:00.000Z") },
    { tier: "silver", kind: "Quiz", title: "Coca-Cola quiz", video: null, at: new Date("2026-12-12T15:20:00.000Z") },
  ],
  next: { tier: "gold", kind: "Video share", title: video.title, line: video.line, points: 500, video: "coca-cola-nibiru" },
  position: { x: 31, y: 65 },
  scans: 2,
};
const myOrion: MyStatuette = {
  ...myVega,
  statuetteId: "S002",
  hintId: "h3m8x1",
  name: "Orion",
  tier: "bronze",
  completed: [myVega.completed[0]],
  next: null,
  position: { x: 57, y: 33 },
  scans: 1,
};
const coca = { name: "Coca-Cola" };

const scanVega = decideScan({ statuette: vega, brand: coca, attendee: demo, myStatuette: myVega }, { attendeeId: "a1", statuetteId: "S001", at });
if (scanVega.status !== 200) throw new Error("the stage scan must succeed");
const verifyVega = decideVerifyShare(
  { statuette: vega, attendee: demo, myStatuette: scanVega.write.myStatuette },
  { attendeeId: "a1", statuetteId: "S001", network: "instagram", at },
);
if (verifyVega.status !== 200 || !verifyVega.write) throw new Error("the stage verify-share must complete gold");
const secondPress = decideVerifyShare(
  { statuette: vega, attendee: { ...demo, ...verifyVega.write.attendee }, myStatuette: verifyVega.write.myStatuette },
  { attendeeId: "a1", statuetteId: "S001", network: "instagram", at },
);

// A statuette whose every tier is a released Video share, run by the organiser.
const allVideo: Statuette = { ...vega, brandId: null, challenges: { bronze: video, silver: video, gold: video } };
const fresh: Attendee = { nickname: "new", ageBand: "18-24" };

/** Scans, then presses Verify, from the given state; returns the verify-share decision. */
const scanThenVerify = (statuette: Statuette, attendee: Attendee, myStatuette: MyStatuette | null) => {
  const scan = decideScan({ statuette, brand: null, attendee, myStatuette }, { attendeeId: "a2", statuetteId: "S090", at });
  if (scan.status !== 200) throw new Error("scan failed");
  return decideVerifyShare(
    { statuette, attendee: { ...attendee, ...scan.write.attendee }, myStatuette: scan.write.myStatuette },
    { attendeeId: "a2", statuetteId: "S090", network: "tiktok", at },
  );
};
const completedWrite = (decision: ReturnType<typeof decideVerifyShare>) => {
  if (decision.status !== 200 || !decision.write) throw new Error(`expected a completion, got ${JSON.stringify(decision.answer)}`);
  return decision.write;
};

describe("decideScan", () => {
  test("an unknown statuette writes nothing", () => {
    expect(decideScan({ statuette: null, brand: null, attendee: demo, myStatuette: null }, { attendeeId: "a1", statuetteId: "X", at })).toEqual({
      status: 404,
      answer: { error: "unknown_statuette" },
    });
  });

  test("an attendee with no document is not onboarded and nothing is written", () => {
    expect(decideScan({ statuette: vega, brand: coca, attendee: null, myStatuette: null }, { attendeeId: "a1", statuetteId: "S001", at })).toEqual({
      status: 409,
      answer: { error: "not_onboarded" },
    });
  });

  test("tiers only in order: an unclaimed statuette offers bronze, then the tier after the attendee's", () => {
    const first = decideScan({ statuette: allVideo, brand: null, attendee: fresh, myStatuette: null }, { attendeeId: "a2", statuetteId: "S090", at });
    expect(first.status === 200 && first.answer.offered).toBe("bronze");
    expect(scanVega.answer.offered).toBe("gold");
  });

  test("an unreleased next tier offers nothing", () => {
    const scan = decideScan({ statuette: orion, brand: coca, attendee: demo, myStatuette: myOrion }, { attendeeId: "a1", statuetteId: "S002", at });
    if (scan.status !== 200) throw new Error("scan failed");
    expect(scan.answer.offered).toBeNull();
    expect(scan.write.myStatuette.next).toBeNull();
    expect(scan.write.scan.tierOffered).toBeNull();
  });

  test("unique visitors and the age band split move only on the first scan of the statuette, of the brand, of the festival", () => {
    const first = decideScan({ statuette: vega, brand: coca, attendee: fresh, myStatuette: null }, { attendeeId: "a2", statuetteId: "S001", at });
    if (first.status !== 200) throw new Error("scan failed");
    expect(first.write.counters).toEqual({
      "coca-cola": { scans: 1, "statuettes.S001.scans": 1, "statuettes.S001.uniqueVisitors": 1, uniqueVisitors: 1, "visitorsByAgeBand.18-24": 1 },
      festival: { scans: 1, uniqueVisitors: 1, "visitorsByAgeBand.18-24": 1 },
    });
    expect(first.write.attendee).toEqual({ scans: 1, brandsScanned: ["coca-cola"] });

    // Another brand's statuette after that: new to the statuette and the brand, not to the festival.
    const otherBrand = decideScan(
      { statuette: { ...vega, brandId: "ursus" }, brand: { name: "Ursus" }, attendee: { ...fresh, ...first.write.attendee }, myStatuette: null },
      { attendeeId: "a2", statuetteId: "S010", at },
    );
    expect(otherBrand.status === 200 && otherBrand.write.counters).toEqual({
      ursus: { scans: 1, "statuettes.S010.scans": 1, "statuettes.S010.uniqueVisitors": 1, uniqueVisitors: 1, "visitorsByAgeBand.18-24": 1 },
      festival: { scans: 1 },
    });

    // A new statuette of a brand already scanned: new to the statuette only.
    const sameBrand = decideScan({ statuette: orion, brand: coca, attendee: demo, myStatuette: null }, { attendeeId: "a1", statuetteId: "S002", at });
    expect(sameBrand.status === 200 && sameBrand.write.counters).toEqual({
      "coca-cola": { scans: 1, "statuettes.S002.scans": 1, "statuettes.S002.uniqueVisitors": 1 },
      festival: { scans: 1 },
    });

    // A repeat scan: scans only.
    expect(scanVega.write.counters).toEqual({ "coca-cola": { scans: 1, "statuettes.S001.scans": 1 }, festival: { scans: 1 } });
    expect(scanVega.write.attendee).toEqual({ scans: 4, brandsScanned: ["coca-cola"] });
    expect(scanVega.write.myStatuette.scans).toBe(3);
  });

  test("a statuette the organiser runs has brandId null and counts under counters/organiser", () => {
    const scan = decideScan({ statuette: allVideo, brand: null, attendee: fresh, myStatuette: null }, { attendeeId: "a2", statuetteId: "S090", at });
    if (scan.status !== 200) throw new Error("scan failed");
    expect(scan.write.myStatuette).toMatchObject({ brandId: null, brandName: "Nibiru", tier: null, position: null, scans: 1 });
    expect(scan.write.scan).toEqual({ attendeeId: "a2", statuetteId: "S090", brandId: null, at, tierOffered: "bronze" });
    expect(Object.keys(scan.write.counters)).toEqual(["organiser", "festival"]);
    expect(scan.write.attendee.brandsScanned).toEqual(["organiser"]);
  });
});

describe("decideVerifyShare", () => {
  test("points are 100 at bronze, 250 at silver, 500 at gold, and claimed goes up only on a bronze completion", () => {
    const bronze = completedWrite(scanThenVerify(allVideo, fresh, null));
    expect(bronze.completion.points).toBe(100);
    expect(bronze.attendee).toEqual({ balance: 100, pointsEarned: 100, claimed: 1 });
    expect(bronze.myStatuette.position).toEqual(allVideo.position);

    const afterBronze = { ...fresh, ...bronze.attendee, scans: 1, brandsScanned: ["organiser"] };
    const silver = completedWrite(scanThenVerify(allVideo, afterBronze, bronze.myStatuette));
    expect(silver.completion.points).toBe(250);
    expect(silver.attendee).toEqual({ balance: 350, pointsEarned: 350, claimed: 1 });

    const gold = completedWrite(scanThenVerify(allVideo, { ...afterBronze, ...silver.attendee }, silver.myStatuette));
    expect(gold.completion.points).toBe(500);
    expect(gold.attendee).toEqual({ balance: 850, pointsEarned: 850, claimed: 1 });
    expect(gold.myStatuette.completed.map((done) => done.tier)).toEqual(["bronze", "silver", "gold"]);
  });

  test("the stage completion: gold, 500 points added, balance 950, with its writes", () => {
    const write = completedWrite(verifyVega);
    expect(verifyVega.answer).toMatchObject({ tier: "gold", pointsAdded: 500, milestoneBonus: 0, balance: 950, pointsEarned: 950, alreadyCompleted: false });
    expect(write.completionId).toBe("a1_S001_gold");
    expect(write.completion).toEqual({ attendeeId: "a1", statuetteId: "S001", brandId: "coca-cola", tier: "gold", kind: "Video share", at, points: 500 });
    expect(write.leaderboard).toEqual({ nickname: "stage_demo", pointsEarned: 950 });
    expect(write.myStatuette).toMatchObject({ tier: "gold", next: null });
    expect(write.counters).toEqual({
      "coca-cola": { "completions.gold": 1, "statuettes.S001.completions.gold": 1, sharedVideos: 1, pointsGivenOut: 500 },
      festival: { "completions.gold": 1, sharedVideos: 1, pointsGivenOut: 500 },
    });
  });

  test("a share holds no attendee id", () => {
    expect(completedWrite(verifyVega).share).toEqual({ statuetteId: "S001", brandId: "coca-cola", tier: "gold", at, ageBand: "25-34", network: "instagram" });
  });

  test("a second press writes nothing and answers the same numbers with alreadyCompleted: true", () => {
    expect(secondPress).toEqual({ status: 200, answer: { ...verifyVega.answer, alreadyCompleted: true }, write: null });
  });

  test("a next challenge that is not a Video share cannot be completed", () => {
    const scan = decideScan({ statuette: vega, brand: coca, attendee: fresh, myStatuette: null }, { attendeeId: "a2", statuetteId: "S001", at });
    if (scan.status !== 200) throw new Error("scan failed");
    expect(
      decideVerifyShare({ statuette: vega, attendee: fresh, myStatuette: scan.write.myStatuette }, { attendeeId: "a2", statuetteId: "S001", network: "instagram", at }),
    ).toEqual({ status: 409, answer: { error: "nothing_to_complete" } });
  });

  test("tiers only in order: a next challenge that skips a tier cannot be completed", () => {
    const skipping: MyStatuette = { ...myVega, tier: "bronze", next: myVega.next };
    expect(decideVerifyShare({ statuette: vega, attendee: demo, myStatuette: skipping }, { attendeeId: "a1", statuetteId: "S001", network: "instagram", at }).status).toBe(409);
  });

  test("never scanned: nothing to complete", () => {
    expect(decideVerifyShare({ statuette: vega, attendee: demo, myStatuette: null }, { attendeeId: "a1", statuetteId: "S001", network: "instagram", at }).status).toBe(409);
  });

  test.each([
    [4, 500],
    [9, 1000],
    [99, 2500],
    [5, 0],
  ])("a bronze completion from %i claimed gives a milestone bonus of %i, added to the festival's points given out only", (claimed, bonus) => {
    const write = completedWrite(scanThenVerify(allVideo, { ...fresh, claimed, scans: 1, brandsScanned: ["organiser"] }, null));
    expect(write.attendee).toEqual({ balance: 100 + bonus, pointsEarned: 100 + bonus, claimed: claimed + 1 });
    expect(write.counters.organiser.pointsGivenOut).toBe(100);
    expect(write.counters.festival.pointsGivenOut).toBe(100 + bonus);
  });

  test("a statuette the organiser runs counts its completion under counters/organiser", () => {
    const write = completedWrite(scanThenVerify(allVideo, fresh, null));
    expect(write.completion.brandId).toBeNull();
    expect(write.share.brandId).toBeNull();
    expect(Object.keys(write.counters)).toEqual(["organiser", "festival"]);
  });
});

test("every file in contract/samples is the answer of its type that the logic gives", () => {
  const scanOrion = decideScan({ statuette: orion, brand: coca, attendee: demo, myStatuette: myOrion }, { attendeeId: "a1", statuetteId: "S002", at });
  const samples: Record<string, ScanAnswer | VerifyShareAnswer | ErrorAnswer> = {
    "scan-offered-gold.json": scanVega.answer,
    "scan-offered-nothing.json": scanOrion.answer,
    "verify-share.json": verifyVega.answer,
    "verify-share-already-completed.json": secondPress.answer,
    "error-unauthenticated.json": { error: "unauthenticated" },
    "error-bad-request.json": { error: "bad_request" },
    "error-unknown-statuette.json": decideScan({ statuette: null, brand: null, attendee: demo, myStatuette: null }, { attendeeId: "a1", statuetteId: "X", at }).answer,
    "error-not-onboarded.json": decideScan({ statuette: vega, brand: coca, attendee: null, myStatuette: null }, { attendeeId: "a1", statuetteId: "S001", at }).answer,
    "error-nothing-to-complete.json": decideVerifyShare({ statuette: vega, attendee: demo, myStatuette: null }, { attendeeId: "a1", statuetteId: "S001", network: "instagram", at }).answer,
  };
  const dir = new URL("../../contract/samples/", import.meta.url);
  expect(readdirSync(dir).sort()).toEqual(Object.keys(samples).sort());
  for (const [file, answer] of Object.entries(samples)) {
    expect(JSON.parse(readFileSync(new URL(file, dir), "utf8")), file).toEqual(answer);
  }
});
