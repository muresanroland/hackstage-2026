import { getApps, initializeApp } from "firebase/app";

// Each variable is read by its full name so Next.js can inline it in the browser bundle.
export const firebaseWebConfig = () => ({
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
});

export const firebaseWebApp = () =>
  getApps()[0] ?? initializeApp(firebaseWebConfig());
