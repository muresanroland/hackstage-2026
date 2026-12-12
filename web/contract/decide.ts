// The decisions of POST /api/scan and POST /api/verify-share, without Firestore: each takes the
// documents the route has read in its transaction and returns what to write and what to answer.
import type {
  Attendee,
  Brand,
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
  VerifyShareAnswer,
} from "./types";

export const TIERS: Tier[] = ["bronze", "silver", "gold"];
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

export type VerifyShareDecision =
  | { status: 409; answer: ErrorAnswer }
  | {
      status: 200;
      answer: VerifyShareAnswer;
      /** null on a second press: nothing is written. */
      write: {
        completionId: string;
        completion: Completion;
        /** A new document in shares. */
        share: Share;
        myStatuette: MyStatuette;
        /** Merged into attendees/{attendeeId}. */
        attendee: Required<Pick<Attendee, "balance" | "pointsEarned" | "claimed">>;
        leaderboard: LeaderboardEntry;
        counters: Increments;
      } | null;
    };

const tierAfter = (tier: Tier | null): Tier | undefined => TIERS[tier ? TIERS.indexOf(tier) + 1 : 0];

export const nextChallenge = (statuette: Statuette, tier: Tier | null): NextChallenge | null => {
  const next = tierAfter(tier);
  if (!next || !statuette.challenges[next].released) return null;
  const { kind, title, line, video } = statuette.challenges[next];
  return { tier: next, kind, title, line, points: POINTS[next], video };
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

/** Call after the share check has passed. */
export function decideVerifyShare(
  state: { statuette: Statuette | null; attendee: Attendee | null; myStatuette: MyStatuette | null },
  input: { attendeeId: string; statuetteId: string; network: Network; at: Date },
): VerifyShareDecision {
  const { statuette, attendee, myStatuette } = state;
  const { attendeeId, statuetteId, network, at } = input;
  const nothing: VerifyShareDecision = { status: 409, answer: { error: "nothing_to_complete" } };
  if (!statuette || !attendee || !myStatuette) return nothing;

  const balance = attendee.balance ?? 0;
  const pointsEarned = attendee.pointsEarned ?? 0;
  const claimed = attendee.claimed ?? 0;
  const tier = tierAfter(myStatuette.tier);
  const challenge = tier && statuette.challenges[tier];

  if (!tier || !challenge || myStatuette.next?.tier !== tier || !challenge.released || challenge.kind !== "Video share") {
    const last = myStatuette.completed.at(-1);
    if (myStatuette.next || last?.kind !== "Video share") return nothing;
    // A second press: the same numbers, nothing written.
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
  const { kind, title, video } = challenge;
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
      share: { statuetteId, brandId, tier, at, ageBand: attendee.ageBand, network },
      myStatuette: mine,
      attendee: attendeeNow,
      leaderboard: { nickname: attendee.nickname, pointsEarned: attendeeNow.pointsEarned },
      counters: {
        [brandId ?? "organiser"]: {
          [`completions.${tier}`]: 1,
          [`statuettes.${statuetteId}.completions.${tier}`]: 1,
          sharedVideos: 1,
          pointsGivenOut: points,
        },
        festival: { [`completions.${tier}`]: 1, sharedVideos: 1, pointsGivenOut: points + bonus },
      },
    },
  };
}
