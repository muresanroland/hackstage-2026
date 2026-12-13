// The contract of the epic "Build the hackathon demo" (hackstage-2026-ek3), as types.
// Times: a Date in a document (Firestore stores it as a Timestamp; read it back with toDate()),
// an ISO 8601 string in route JSON. Positions are in percent of the festival map image.

export type Tier = "bronze" | "silver" | "gold";
export type ChallengeKind = "Follow" | "Photo" | "Quiz" | "Try-out" | "Video share";
export type AgeBand = "18-24" | "25-34" | "35-44" | "45+";
export type Network = "instagram" | "tiktok";
export type Position = { x: number; y: number };

export const TIERS: Tier[] = ["bronze", "silver", "gold"];
export const AGE_BANDS: AgeBand[] = ["18-24", "25-34", "35-44", "45+"];

// Documents

/** statuettes/{statuetteId}. Server only. */
export type Statuette = {
  name: string;
  /** null when the organiser runs it. */
  brandId: string | null;
  position: Position;
  hintId: string;
  challenges: Record<Tier, Challenge>;
};

export type Challenge = {
  kind: ChallengeKind;
  title: string;
  line: string;
  released: boolean;
  /** A file name without extension, null unless a Video share has one. */
  video: string | null;
  /** The Instagram account to follow, without the @, null unless a Follow has one. */
  instagram: string | null;
  /** The questions with the index of each right option, null unless a Quiz has them. */
  quiz: (QuizQuestion & { answer: number })[] | null;
};

/** A quiz question as the attendee sees it: without its answer. */
export type QuizQuestion = { question: string; options: string[] };

/** brands/{brandId}. Server only. */
export type Brand = { name: string };

/** hints/{hintId}. Public read. */
export type Hint = Position;

/** attendees/{attendeeId}. nickname and ageBand are written once by the app, the rest by the server; absent means 0 or empty. */
export type Attendee = {
  nickname: string;
  ageBand: AgeBand;
  balance?: number;
  pointsEarned?: number;
  claimed?: number;
  scans?: number;
  /** Brand ids; "organiser" stands for the organiser's own statuettes. */
  brandsScanned?: string[];
};

/** attendees/{attendeeId}/statuettes/{statuetteId}, "my statuette". Owner read; server write. */
export type MyStatuette<Time = Date> = {
  statuetteId: string;
  hintId: string;
  name: string;
  brandId: string | null;
  /** "Nibiru" when the organiser runs it. */
  brandName: string;
  /** null before the claim. */
  tier: Tier | null;
  completed: { tier: Tier; kind: ChallengeKind; title: string; video: string | null; at: Time }[];
  /** The next tier's challenge if it is released, else null. */
  next: NextChallenge | null;
  /** null until the claim. */
  position: Position | null;
  scans: number;
};

export type NextChallenge = {
  tier: Tier;
  kind: ChallengeKind;
  title: string;
  line: string;
  points: number;
  video: string | null;
  instagram: string | null;
  quiz: QuizQuestion[] | null;
};

/** leaderboard/{attendeeId}. Signed-in read; server write. */
export type LeaderboardEntry = { nickname: string; pointsEarned: number };

/** scans/{autoId}. Server only. */
export type Scan = {
  attendeeId: string;
  statuetteId: string;
  brandId: string | null;
  at: Date;
  tierOffered: Tier | null;
};

/** completions/{attendeeId}_{statuetteId}_{tier}. Server only. */
export type Completion = {
  attendeeId: string;
  statuetteId: string;
  brandId: string | null;
  tier: Tier;
  kind: ChallengeKind;
  at: Date;
  points: number;
};

/** shares/{autoId}. Public read; holds no attendee id. */
export type Share = {
  statuetteId: string;
  brandId: string | null;
  tier: Tier;
  at: Date;
  ageBand: AgeBand;
  network: Network;
};

/** counters/festival, counters/organiser, counters/{brandId}. Public read. */
export type Counter = {
  scans: number;
  uniqueVisitors: number;
  completions: Record<Tier, number>;
  sharedVideos: number;
  pointsGivenOut: number;
  visitorsByAgeBand: Record<AgeBand, number>;
  /** Brand and organiser documents only. */
  statuettes?: Record<string, { scans: number; uniqueVisitors: number; completions: Record<Tier, number> }>;
  /** Brand documents only. */
  redemptions?: number;
};

/** rewards/{rewardId}. Public read. */
export type Reward = {
  name: string;
  price: number;
  /** null for the organiser. */
  brandId: string | null;
  /** Display name. */
  offeredBy: string;
};

// Routes: Authorization: Bearer <Firebase ID token>, a JSON body, a JSON answer.

/** POST /api/scan */
export type ScanBody = { statuetteId: string };
/** 200 */
export type ScanAnswer = { statuette: MyStatuette<string>; offered: Tier | null };

/** POST /api/verify-share: completes a Video share. */
export type VerifyShareBody = { statuetteId: string; network: Network };
/** POST /api/complete: completes a Follow (no answers) or a Quiz (the index of the option picked, per question). */
export type CompleteBody = { statuetteId: string; answers?: number[] };
/** 200, from both routes that complete a challenge. */
export type CompletionAnswer = {
  tier: Tier;
  pointsAdded: number;
  milestoneBonus: number;
  balance: number;
  pointsEarned: number;
  statuette: MyStatuette<string>;
  alreadyCompleted: boolean;
};

/** 401 unauthenticated, 400 bad_request (every route); 404 unknown_statuette, 409 not_onboarded (scan); 409 nothing_to_complete (verify-share, complete); 409 wrong_answers (complete). */
export type ErrorAnswer = {
  error: "unauthenticated" | "bad_request" | "unknown_statuette" | "not_onboarded" | "nothing_to_complete" | "wrong_answers";
};
