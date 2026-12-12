import type { Timestamp } from "firebase-admin/firestore";
import { decideScan } from "@/contract/decide";
import type { Attendee, Brand, MyStatuette, Statuette } from "@/contract/types";
import { attendeeId, db, fail, increment, isId, read, withDates } from "@/lib/routes";

export async function POST(request: Request) {
  const uid = await attendeeId(request);
  if (!uid) return fail(401, "unauthenticated");
  const body = await request.json().catch(() => null);
  const statuetteId = body?.statuetteId;
  if (!isId(statuetteId)) return fail(400, "bad_request");

  const firestore = db();
  const attendeeRef = firestore.doc(`attendees/${uid}`);
  const mineRef = attendeeRef.collection("statuettes").doc(statuetteId);
  const decision = await firestore.runTransaction(async (tx) => {
    const [statuette, attendee, mine] = await Promise.all([
      read<Statuette>(tx, firestore.doc(`statuettes/${statuetteId}`)),
      read<Attendee>(tx, attendeeRef),
      read<MyStatuette<Timestamp>>(tx, mineRef),
    ]);
    const brand = statuette?.brandId ? await read<Brand>(tx, firestore.doc(`brands/${statuette.brandId}`)) : null;
    const decision = decideScan(
      { statuette, brand, attendee, myStatuette: mine && withDates(mine) },
      { attendeeId: uid, statuetteId, at: new Date() },
    );
    if (decision.status === 200) {
      const { scan, myStatuette, attendee, counters } = decision.write;
      tx.create(firestore.collection("scans").doc(), scan);
      tx.set(mineRef, myStatuette);
      tx.set(attendeeRef, attendee, { merge: true });
      increment(tx, counters);
    }
    return decision;
  });
  return Response.json(decision.answer, { status: decision.status });
}
