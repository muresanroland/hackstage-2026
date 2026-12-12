// What POST /api/scan and POST /api/verify-share share: the token, the error answers, typed reads
// and the counter increments. The decisions themselves are in contract/decide.ts.
import { getAuth } from "firebase-admin/auth";
import {
  FieldValue,
  getFirestore,
  type DocumentData,
  type DocumentReference,
  type FirestoreDataConverter,
  type QueryDocumentSnapshot,
  type Timestamp,
  type Transaction,
  type WithFieldValue,
} from "firebase-admin/firestore";
import type { Increments } from "@/contract/decide";
import type { ErrorAnswer, MyStatuette } from "@/contract/types";
import { firebaseAdminApp } from "./firebase-admin";

export const db = () => getFirestore(firebaseAdminApp());

/** The attendee id: the uid of the request's Firebase ID token, or null when it has none or a bad one. */
export async function attendeeId(request: Request): Promise<string | null> {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return null;
  try {
    return (await getAuth(firebaseAdminApp()).verifyIdToken(token)).uid;
  } catch {
    return null;
  }
}

export const fail = (status: number, error: ErrorAnswer["error"]) => Response.json({ error } satisfies ErrorAnswer, { status });

/** A document id from a request body: letters, digits, "_" and "-" only, so it can never reach another path. */
export const isId = (value: unknown): value is string => typeof value === "string" && /^[\w-]+$/.test(value);

/** Types a document as the contract type the seed and the routes write it in. */
export const stored = <T extends DocumentData>(): FirestoreDataConverter<T, T> => ({
  toFirestore(data: WithFieldValue<T>) {
    return data;
  },
  fromFirestore(snapshot: QueryDocumentSnapshot<T, T>) {
    return snapshot.data();
  },
});

/** Reads a document as its contract type; null when it does not exist. */
export async function read<T extends DocumentData>(tx: Transaction, ref: DocumentReference): Promise<T | null> {
  return (await tx.get(ref.withConverter(stored<T>()))).data() ?? null;
}

/** "My statuette" as read from Firestore, with its Timestamps turned back into Dates. */
export const withDates = (mine: MyStatuette<Timestamp>): MyStatuette => ({
  ...mine,
  completed: mine.completed.map((done) => ({ ...done, at: done.at.toDate() })),
});

/** Adds the decision's increments to the counter documents, which the seed creates. */
export function increment(tx: Transaction, counters: Increments) {
  for (const [id, fields] of Object.entries(counters)) {
    const increments = Object.entries(fields).map(([path, amount]) => [path, FieldValue.increment(amount)]);
    tx.update(db().doc(`counters/${id}`), Object.fromEntries(increments));
  }
}
