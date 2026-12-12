import type { Timestamp } from "firebase-admin/firestore";
import { decideVerifyShare } from "@/contract/decide";
import type { Attendee, MyStatuette, Statuette } from "@/contract/types";
import { attendeeId, db, fail, increment, isId, read, withDates } from "@/lib/routes";
import { shareVerified } from "@/lib/share-check";

export async function POST(request: Request) {
  const uid = await attendeeId(request);
  if (!uid) return fail(401, "unauthenticated");
  const body = await request.json().catch(() => null);
  const statuetteId = body?.statuetteId;
  const network = body?.network;
  if (!isId(statuetteId) || (network !== "instagram" && network !== "tiktok")) return fail(400, "bad_request");
  if (!(await shareVerified())) return fail(409, "nothing_to_complete");

  const firestore = db();
  const attendeeRef = firestore.doc(`attendees/${uid}`);
  const mineRef = attendeeRef.collection("statuettes").doc(statuetteId);
  const decision = await firestore.runTransaction(async (tx) => {
    const [statuette, attendee, mine] = await Promise.all([
      read<Statuette>(tx, firestore.doc(`statuettes/${statuetteId}`)),
      read<Attendee>(tx, attendeeRef),
      read<MyStatuette<Timestamp>>(tx, mineRef),
    ]);
    const decision = decideVerifyShare(
      { statuette, attendee, myStatuette: mine && withDates(mine) },
      { attendeeId: uid, statuetteId, network, at: new Date() },
    );
    if (decision.status === 200 && decision.write) {
      const { completionId, completion, share, myStatuette, attendee, leaderboard, counters } = decision.write;
      tx.create(firestore.doc(`completions/${completionId}`), completion);
      tx.create(firestore.collection("shares").doc(), share);
      tx.set(mineRef, myStatuette);
      tx.set(attendeeRef, attendee, { merge: true });
      tx.set(firestore.doc(`leaderboard/${uid}`), leaderboard);
      increment(tx, counters);
    }
    return decision;
  });
  return Response.json(decision.answer, { status: decision.status });
}
