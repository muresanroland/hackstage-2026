import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { decideComplete, decideScan, decideVerifyShare } from "./decide";
import type { Attendee, Challenge, ErrorAnswer, MyStatuette, ScanAnswer, Statuette, CompletionAnswer } from "./types";

const at = new Date("2026-12-12T19:30:00.000Z");
const none = { video: null, instagram: null, quiz: null };
const follow: Challenge = {
  ...none,
  kind: "Follow",
  title: "Follow Coca-Cola on Instagram",
  line: "Follow the brand on Instagram, then come back and press Verify.",
  released: true,
  instagram: "cocacola",
};
const quiz: Challenge = {
  ...none,
  kind: "Quiz",
  title: "Coca-Cola quiz",
  line: "Answer two questions about the brand.",
  released: true,
  quiz: [
    { question: "In which year was Coca-Cola first served?", options: ["1886", "1923", "1955"], answer: 0 },
    { question: "In which city was Coca-Cola invented?", options: ["New York", "Atlanta", "Chicago"], answer: 1 },
  ],
};
const video: Challenge = {
  ...none,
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
    bronze: follow,
    silver: quiz,
    gold: video,
  },
};
const orionQuiz: Challenge = {
  ...quiz,
  title: "Red Bull quiz",
  line: "Answer three questions about the brand.",
  quiz: [
    { question: "In which country was Red Bull founded?", options: ["Germany", "Austria", "Switzerland"], answer: 1 },
    { question: "In which year was the first can of Red Bull sold?", options: ["1987", "1997", "2007"], answer: 0 },
    { question: "What does Red Bull give you, by its slogan?", options: ["Power", "Energy", "Wings"], answer: 2 },
  ],
};
const orion: Statuette = {
  name: "Orion",
  brandId: "red-bull",
  position: { x: 57, y: 33 },
  hintId: "h3m8x1",
  challenges: {
    bronze: { ...follow, title: "Follow Red Bull on Instagram", instagram: "redbull" },
    silver: orionQuiz,
    gold: { ...video, video: "red-bull-nibiru" },
  },
};
const demo: Attendee = { nickname: "stage_demo", ageBand: "25-34", balance: 450, pointsEarned: 450, claimed: 2, scans: 3, brandsScanned: ["coca-cola", "red-bull"] };
const myVega: MyStatuette = {
  statuetteId: "S001",
  hintId: "h7k2q9",
  name: "Vega",
  brandId: "coca-cola",
  brandName: "Coca-Cola",
  tier: "silver",
  completed: [
    { tier: "bronze", kind: "Follow", title: follow.title, video: null, at: new Date("2026-12-12T14:05:00.000Z") },
    { tier: "silver", kind: "Quiz", title: "Coca-Cola quiz", video: null, at: new Date("2026-12-12T15:20:00.000Z") },
  ],
  next: { tier: "gold", kind: "Video share", title: video.title, line: video.line, points: 500, video: "coca-cola-nibiru", instagram: null, quiz: null },
  position: { x: 31, y: 65 },
  scans: 2,
};
const myOrion: MyStatuette = {
  statuetteId: "S002",
  hintId: "h3m8x1",
  name: "Orion",
  brandId: "red-bull",
  brandName: "Red Bull",
  tier: "bronze",
  completed: [{ tier: "bronze", kind: "Follow", title: orion.challenges.bronze.title, video: null, at: new Date("2026-12-12T14:05:00.000Z") }],
  next: {
    tier: "silver",
    kind: "Quiz",
    title: orionQuiz.title,
    line: orionQuiz.line,
    points: 250,
    video: null,
    instagram: null,
    quiz: (orionQuiz.quiz ?? []).map(({ question, options }) => ({ question, options })),
  },
  position: { x: 57, y: 33 },
  scans: 1,
};
const coca = { name: "Coca-Cola" };
const redBull = { name: "Red Bull" };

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
    const silverHeld: Statuette = { ...orion, challenges: { ...orion.challenges, silver: { ...orionQuiz, released: false } } };
    const scan = decideScan({ statuette: silverHeld, brand: redBull, attendee: demo, myStatuette: myOrion }, { attendeeId: "a1", statuetteId: "S002", at });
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
    const sameBrand = decideScan({ statuette: vega, brand: coca, attendee: demo, myStatuette: null }, { attendeeId: "a1", statuetteId: "S003", at });
    expect(sameBrand.status === 200 && sameBrand.write.counters).toEqual({
      "coca-cola": { scans: 1, "statuettes.S003.scans": 1, "statuettes.S003.uniqueVisitors": 1 },
      festival: { scans: 1 },
    });

    // A repeat scan: scans only.
    expect(scanVega.write.counters).toEqual({ "coca-cola": { scans: 1, "statuettes.S001.scans": 1 }, festival: { scans: 1 } });
    expect(scanVega.write.attendee).toEqual({ scans: 4, brandsScanned: ["coca-cola", "red-bull"] });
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

// A new account on Vega: the bronze Follow, then the silver Quiz.
const newOnVega = decideScan({ statuette: vega, brand: coca, attendee: fresh, myStatuette: null }, { attendeeId: "a3", statuetteId: "S001", at });
if (newOnVega.status !== 200) throw new Error("scan failed");
const afterScan = { ...fresh, ...newOnVega.write.attendee };
const followVega = decideComplete({ statuette: vega, attendee: afterScan, myStatuette: newOnVega.write.myStatuette }, { attendeeId: "a3", statuetteId: "S001", answers: null, at });
const followWrite = (() => {
  if (followVega.status !== 200 || !followVega.write) throw new Error("the Follow must complete bronze");
  return followVega.write;
})();
const afterFollow = { attendee: { ...afterScan, ...followWrite.attendee }, myStatuette: followWrite.myStatuette };
const answerQuiz = (answers: number[]) => decideComplete({ statuette: vega, ...afterFollow }, { attendeeId: "a3", statuetteId: "S001", answers, at });

describe("decideComplete", () => {
  test("a new account's scan of Vega offers the Follow, with its account and no quiz", () => {
    expect(newOnVega.answer.statuette.next).toEqual({ tier: "bronze", kind: "Follow", title: follow.title, line: follow.line, points: 100, video: null, instagram: "cocacola", quiz: null });
  });

  test("the Follow claims the statuette: bronze, 100 points, no share and no shared video", () => {
    expect(followVega.answer).toMatchObject({ tier: "bronze", pointsAdded: 100, balance: 100, alreadyCompleted: false });
    expect(followWrite.completion).toEqual({ attendeeId: "a3", statuetteId: "S001", brandId: "coca-cola", tier: "bronze", kind: "Follow", at, points: 100 });
    expect(followWrite).not.toHaveProperty("share");
    expect(followWrite.counters).toEqual({
      "coca-cola": { "completions.bronze": 1, "statuettes.S001.completions.bronze": 1, pointsGivenOut: 100 },
      festival: { "completions.bronze": 1, pointsGivenOut: 100 },
    });
    expect(followWrite.myStatuette).toMatchObject({ tier: "bronze", position: vega.position });
  });

  test("the quiz comes next without its answers", () => {
    expect(followWrite.myStatuette.next?.quiz).toEqual([
      { question: "In which year was Coca-Cola first served?", options: ["1886", "1923", "1955"] },
      { question: "In which city was Coca-Cola invented?", options: ["New York", "Atlanta", "Chicago"] },
    ]);
  });

  test.each([[[0, 0]], [[1, 1]], [[0]], [[]]])("answers %j are wrong and nothing is written", (answers) => {
    expect(answerQuiz(answers)).toEqual({ status: 409, answer: { error: "wrong_answers" } });
  });

  test("the right answers give silver and 250 points", () => {
    const decision = answerQuiz([0, 1]);
    expect(decision.answer).toMatchObject({ tier: "silver", pointsAdded: 250, balance: 350, alreadyCompleted: false });
    expect(decision.status === 200 && decision.write?.completion.kind).toBe("Quiz");
  });

  test("a second Follow press writes nothing and answers alreadyCompleted, even with the quiz next", () => {
    expect(decideComplete({ statuette: vega, ...afterFollow }, { attendeeId: "a3", statuetteId: "S001", answers: null, at })).toEqual({
      status: 200,
      answer: { ...followVega.answer, alreadyCompleted: true },
      write: null,
    });
  });

  test("a Follow press when the Follow is not next, and answers when no quiz is next, complete nothing", () => {
    expect(decideComplete({ statuette: vega, attendee: demo, myStatuette: myVega }, { attendeeId: "a1", statuetteId: "S001", answers: null, at }).status).toBe(409);
    expect(decideComplete({ statuette: vega, attendee: fresh, myStatuette: newOnVega.write.myStatuette }, { attendeeId: "a3", statuetteId: "S001", answers: [0, 1], at }).status).toBe(409);
  });

  test("a challenge the app cannot run completes nothing: a Follow with no account, a Quiz with no questions, a Video share with no video", () => {
    const bare = (challenge: Challenge): Statuette => ({ ...vega, challenges: { bronze: { ...challenge, ...none }, silver: quiz, gold: video } });
    const scan = (statuette: Statuette) => {
      const done = decideScan({ statuette, brand: coca, attendee: fresh, myStatuette: null }, { attendeeId: "a3", statuetteId: "S001", at });
      if (done.status !== 200) throw new Error("scan failed");
      return { statuette, attendee: fresh, myStatuette: done.write.myStatuette };
    };
    expect(decideComplete(scan(bare(follow)), { attendeeId: "a3", statuetteId: "S001", answers: null, at }).status).toBe(409);
    expect(decideComplete(scan(bare(quiz)), { attendeeId: "a3", statuetteId: "S001", answers: [], at }).status).toBe(409);
    expect(decideVerifyShare(scan(bare(video)), { attendeeId: "a3", statuetteId: "S001", network: "instagram", at }).status).toBe(409);
  });
});

test("every file in contract/samples is the answer of its type that the logic gives", () => {
  const scanOrion = decideScan({ statuette: orion, brand: redBull, attendee: demo, myStatuette: myOrion }, { attendeeId: "a1", statuetteId: "S002", at });
  const samples: Record<string, ScanAnswer | CompletionAnswer | ErrorAnswer> = {
    "scan-offered-gold.json": scanVega.answer,
    "scan-offered-silver.json": scanOrion.answer,
    "verify-share.json": verifyVega.answer,
    "verify-share-already-completed.json": secondPress.answer,
    "complete.json": followVega.answer,
    "error-wrong-answers.json": answerQuiz([1, 0]).answer,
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
