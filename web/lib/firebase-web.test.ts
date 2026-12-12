import { afterEach, expect, test, vi } from "vitest";
import { firebaseWebApp, firebaseWebConfig } from "./firebase-web";

afterEach(() => vi.unstubAllEnvs());

test("the Firebase web config comes from the NEXT_PUBLIC_FIREBASE_* variables", () => {
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "key");
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "project");
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_APP_ID", "app");

  expect(firebaseWebConfig()).toEqual({
    apiKey: "key",
    projectId: "project",
    appId: "app",
  });
  expect(firebaseWebApp().options.projectId).toBe("project");
  expect(firebaseWebApp()).toBe(firebaseWebApp());
});
