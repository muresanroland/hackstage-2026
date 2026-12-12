import { getApps, initializeApp } from "firebase/app";
import {
  connectFirestoreEmulator,
  getFirestore,
  type DocumentData,
  type Firestore,
  type FirestoreDataConverter,
  type QueryDocumentSnapshot,
  type WithFieldValue,
} from "firebase/firestore";

// Each variable is read by its full name so Next.js can inline it in the browser bundle.
export const firebaseWebConfig = () => ({
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
});

export const firebaseWebApp = () =>
  getApps()[0] ?? initializeApp(firebaseWebConfig());

let firestore: Firestore | undefined;

/** The browser's Firestore; on the emulator when NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST (host:port) is set. */
export function webFirestore() {
  if (firestore) return firestore;
  firestore = getFirestore(firebaseWebApp());
  const emulator = process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST;
  if (emulator) {
    const [host, port] = emulator.split(":");
    connectFirestoreEmulator(firestore, host, Number(port));
  }
  return firestore;
}

/** Types a document as the contract type the seed and the routes write it in. */
export const stored = <T extends DocumentData>(): FirestoreDataConverter<T, T> => ({
  toFirestore(data: WithFieldValue<T>) {
    return data;
  },
  fromFirestore(snapshot: QueryDocumentSnapshot<T, T>) {
    return snapshot.data();
  },
});
