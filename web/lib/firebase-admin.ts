import { getApps, initializeApp } from "firebase-admin/app";

// No arguments: on App Hosting the Admin SDK finds its credentials and project itself.
export const firebaseAdminApp = () => getApps()[0] ?? initializeApp();
