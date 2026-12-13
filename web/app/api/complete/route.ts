import type { Timestamp } from "firebase-admin/firestore";
import { decideComplete } from "@/contract/decide";
import type { Attendee, MyStatuette, Statuette } from "@/contract/types";
import { attendeeId, db, fail, isId, increment, read, withDates } from "@/lib/routes";
import { followVerified } from "@/lib/share-check";

/** answers: absent for a Follow, the index picked per question for a Quiz. */
const isAnswers = (value: unknown): value is number[] =>
  Array.isArray(value) && value.length <= 10 && value.every((n) => Number.isInteger(n) && n >= 0 && n < 10);

export async function POST(request: Request) {
  const uid = await attendeeId(request);
  if (!uid) return fail(401, "unauthenticated");
  const body = await request.json().catch(() => null);
  const statuetteId = body?.statuetteId;
  const answers = body?.answers ?? null;
  if (!isId(statuetteId) || (answers !== null && !isAnswers(answers))) return fail(400, "bad_request");
  if (!answers && !(await followVerified())) return fail(409, "nothing_to_complete");

  const firestore = db();
  const attendeeRef = firestore.doc(`attendees/${uid}`);
  const mineRef = attendeeRef.collection("statuettes").doc(statuetteId);
  const decision = await firestore.runTransaction(async (tx) => {
    const [statuette, attendee, mine] = await Promise.all([
      read<Statuette>(tx, firestore.doc(`statuettes/${statuetteId}`)),
      read<Attendee>(tx, attendeeRef),
      read<MyStatuette<Timestamp>>(tx, mineRef),
    ]);
    const decision = decideComplete(
      { statuette, attendee, myStatuette: mine && withDates(mine) },
      { attendeeId: uid, statuetteId, answers, at: new Date() },
    );
    if (decision.status === 200 && decision.write) {
      const { completionId, completion, myStatuette, attendee, leaderboard, counters } = decision.write;
      tx.create(firestore.doc(`completions/${completionId}`), completion);
      tx.set(mineRef, myStatuette);
      tx.set(attendeeRef, attendee, { merge: true });
      tx.set(firestore.doc(`leaderboard/${uid}`), leaderboard);
      increment(tx, counters);
    }
    return decision;
  });
  return Response.json(decision.answer, { status: decision.status });
}
