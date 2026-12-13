// The decisions of POST /api/scan, POST /api/verify-share and POST /api/complete, without Firestore: each takes the
// documents the route has read in its transaction and returns what to write and what to answer.
import { TIERS } from "./types.ts";
import type {
  Attendee,
  Brand,
  Challenge,
  ChallengeKind,
  Completion,
  ErrorAnswer,
  LeaderboardEntry,
  MyStatuette,
  Network,
  NextChallenge,
  Scan,
  ScanAnswer,
  Share,
  Statuette,
  Tier,
  CompletionAnswer,
} from "./types";

export const POINTS: Record<Tier, number> = { bronze: 100, silver: 250, gold: 500 };
/** Bonus points when the claimed count reaches the key. */
const MILESTONES: Record<number, number> = { 5: 500, 10: 1000, 100: 2500 };

/** Counter document id ("festival", "organiser" or a brand id) to dotted field path to the amount to add. */
export type Increments = Record<string, Record<string, number>>;

export type ScanDecision =
  | { status: 404 | 409; answer: ErrorAnswer }
  | {
      status: 200;
      answer: ScanAnswer;
      write: {
        /** A new document in scans. */
        scan: Scan;
        myStatuette: MyStatuette;
        /** Merged into attendees/{attendeeId}. */
        attendee: Required<Pick<Attendee, "scans" | "brandsScanned">>;
        counters: Increments;
      };
    };

/** What every completion writes. */
export type CompletionWrite = {
  completionId: string;
  completion: Completion;
  myStatuette: MyStatuette;
  /** Merged into attendees/{attendeeId}. */
  attendee: Required<Pick<Attendee, "balance" | "pointsEarned" | "claimed">>;
  leaderboard: LeaderboardEntry;
  counters: Increments;
};

/** write is null on a second try: nothing is written. */
export type CompleteDecision =
  | { status: 409; answer: ErrorAnswer }
  | { status: 200; answer: CompletionAnswer; write: CompletionWrite | null };

export type VerifyShareDecision =
  | { status: 409; answer: ErrorAnswer }
  | {
      status: 200;
      answer: CompletionAnswer;
      /** A share also writes a new document in shares. */
      write: (CompletionWrite & { share: Share }) | null;
    };

const tierAfter = (tier: Tier | null): Tier | undefined => TIERS[tier ? TIERS.indexOf(tier) + 1 : 0];

export const nextChallenge = (statuette: Statuette, tier: Tier | null): NextChallenge | null => {
  const next = tierAfter(tier);
  if (!next || !statuette.challenges[next].released) return null;
  const { kind, title, line, video, instagram, quiz } = statuette.challenges[next];
  return { tier: next, kind, title, line, points: POINTS[next], video, instagram, quiz: quiz && quiz.map(({ question, options }) => ({ question, options })) };
};

/** Whether the app can run the challenge: a Video share with its video, a Follow with its account, a Quiz with its questions. */
const runnable = (challenge: Challenge): boolean => {
  switch (challenge.kind) {
    case "Video share":
      return !!challenge.video;
    case "Follow":
      return !!challenge.instagram;
    case "Quiz":
      return !!challenge.quiz?.length;
    default:
      return false;
  }
};

/** Only a bronze completion claims, so only it can reach a milestone. */
const milestoneBonus = (tier: Tier, claimed: number) => (tier === "bronze" ? (MILESTONES[claimed] ?? 0) : 0);

const toJson = (mine: MyStatuette): MyStatuette<string> => ({
  ...mine,
  completed: mine.completed.map((done) => ({ ...done, at: done.at.toISOString() })),
});

export function decideScan(
  state: { statuette: Statuette | null; brand: Brand | null; attendee: Attendee | null; myStatuette: MyStatuette | null },
  input: { attendeeId: string; statuetteId: string; at: Date },
): ScanDecision {
  const { statuette, brand, attendee, myStatuette } = state;
  const { attendeeId, statuetteId, at } = input;
  if (!statuette) return { status: 404, answer: { error: "unknown_statuette" } };
  if (!attendee) return { status: 409, answer: { error: "not_onboarded" } };

  const counterId = statuette.brandId ?? "organiser";
  const brandsScanned = attendee.brandsScanned ?? [];
  const firstVisit = (first: boolean): Record<string, number> =>
    first ? { uniqueVisitors: 1, [`visitorsByAgeBand.${attendee.ageBand}`]: 1 } : {};

  const mine: MyStatuette = {
    ...(myStatuette ?? {
      statuetteId,
      hintId: statuette.hintId,
      name: statuette.name,
      brandId: statuette.brandId,
      brandName: brand?.name ?? "Nibiru",
      tier: null,
      completed: [],
      position: null,
    }),
    next: nextChallenge(statuette, myStatuette?.tier ?? null),
    scans: (myStatuette?.scans ?? 0) + 1,
  };
  const offered = mine.next?.tier ?? null;

  return {
    status: 200,
    answer: { statuette: toJson(mine), offered },
    write: {
      scan: { attendeeId, statuetteId, brandId: statuette.brandId, at, tierOffered: offered },
      myStatuette: mine,
      attendee: {
        scans: (attendee.scans ?? 0) + 1,
        brandsScanned: brandsScanned.includes(counterId) ? brandsScanned : [...brandsScanned, counterId],
      },
      counters: {
        [counterId]: {
          scans: 1,
          [`statuettes.${statuetteId}.scans`]: 1,
          ...(myStatuette ? {} : { [`statuettes.${statuetteId}.uniqueVisitors`]: 1 }),
          ...firstVisit(!brandsScanned.includes(counterId)),
        },
        festival: { scans: 1, ...firstVisit(!attendee.scans) },
      },
    },
  };
}

/** Completes the attendee's next challenge if it is of `kind` and the app can run it. A second try at the last
 * completion, when it was of `kind`, answers the same numbers with alreadyCompleted: true and writes nothing. */
function completeNext(
  state: { statuette: Statuette | null; attendee: Attendee | null; myStatuette: MyStatuette | null },
  input: { attendeeId: string; statuetteId: string; at: Date },
  kind: ChallengeKind,
): CompleteDecision {
  const { statuette, attendee, myStatuette } = state;
  const { attendeeId, statuetteId, at } = input;
  const nothing: CompleteDecision = { status: 409, answer: { error: "nothing_to_complete" } };
  if (!statuette || !attendee || !myStatuette) return nothing;

  const balance = attendee.balance ?? 0;
  const pointsEarned = attendee.pointsEarned ?? 0;
  const claimed = attendee.claimed ?? 0;
  const tier = tierAfter(myStatuette.tier);
  const challenge = tier && statuette.challenges[tier];

  if (!tier || !challenge || myStatuette.next?.tier !== tier || !challenge.released || challenge.kind !== kind || !runnable(challenge)) {
    const last = myStatuette.completed.at(-1);
    if (last?.kind !== kind) return nothing;
    return {
      status: 200,
      answer: {
        tier: last.tier,
        pointsAdded: POINTS[last.tier],
        milestoneBonus: milestoneBonus(last.tier, claimed),
        balance,
        pointsEarned,
        statuette: toJson(myStatuette),
        alreadyCompleted: true,
      },
      write: null,
    };
  }

  const points = POINTS[tier];
  const claimedNow = claimed + (tier === "bronze" ? 1 : 0);
  const bonus = milestoneBonus(tier, claimedNow);
  const { title, video } = challenge;
  const mine: MyStatuette = {
    ...myStatuette,
    tier,
    completed: [...myStatuette.completed, { tier, kind, title, video, at }],
    next: nextChallenge(statuette, tier),
    position: tier === "bronze" ? statuette.position : myStatuette.position,
  };
  const attendeeNow = { balance: balance + points + bonus, pointsEarned: pointsEarned + points + bonus, claimed: claimedNow };
  const brandId = statuette.brandId;

  return {
    status: 200,
    answer: {
      tier,
      pointsAdded: points,
      milestoneBonus: bonus,
      balance: attendeeNow.balance,
      pointsEarned: attendeeNow.pointsEarned,
      statuette: toJson(mine),
      alreadyCompleted: false,
    },
    write: {
      completionId: `${attendeeId}_${statuetteId}_${tier}`,
      completion: { attendeeId, statuetteId, brandId, tier, kind, at, points },
      myStatuette: mine,
      attendee: attendeeNow,
      leaderboard: { nickname: attendee.nickname, pointsEarned: attendeeNow.pointsEarned },
      counters: {
        [brandId ?? "organiser"]: { [`completions.${tier}`]: 1, [`statuettes.${statuetteId}.completions.${tier}`]: 1, pointsGivenOut: points },
        festival: { [`completions.${tier}`]: 1, pointsGivenOut: points + bonus },
      },
    },
  };
}

/** A Video share. Call after the share check has passed. */
export function decideVerifyShare(
  state: { statuette: Statuette | null; attendee: Attendee | null; myStatuette: MyStatuette | null },
  input: { attendeeId: string; statuetteId: string; network: Network; at: Date },
): VerifyShareDecision {
  const { attendee } = state;
  const decision = completeNext(state, input, "Video share");
  if (decision.status === 409) return decision;
  if (!decision.write || !attendee) return { ...decision, write: null };
  const { completion, counters } = decision.write;
  const { statuetteId, brandId, tier, at } = completion;
  const shared = (id: string) => ({ ...counters[id], sharedVideos: 1 });
  return {
    ...decision,
    write: {
      ...decision.write,
      share: { statuetteId, brandId, tier, at, ageBand: attendee.ageBand, network: input.network },
      counters: { [brandId ?? "organiser"]: shared(brandId ?? "organiser"), festival: shared("festival") },
    },
  };
}

/** A Follow when answers is null (call after the follow check has passed), a Quiz when it holds the index picked per question. */
export function decideComplete(
  state: { statuette: Statuette | null; attendee: Attendee | null; myStatuette: MyStatuette | null },
  input: { attendeeId: string; statuetteId: string; answers: number[] | null; at: Date },
): CompleteDecision {
  const { statuette, myStatuette } = state;
  const { answers } = input;
  if (!answers) return completeNext(state, input, "Follow");
  const tier = myStatuette && tierAfter(myStatuette.tier);
  const quiz = tier && statuette?.challenges[tier].kind === "Quiz" ? statuette.challenges[tier].quiz : null;
  if (quiz && (answers.length !== quiz.length || quiz.some((q, i) => q.answer !== answers[i]))) return { status: 409, answer: { error: "wrong_answers" } };
  return completeNext(state, input, "Quiz");
}
