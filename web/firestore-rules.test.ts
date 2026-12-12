import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { afterAll, beforeAll, beforeEach, describe, test } from "vitest";

// Runs on the Firestore emulator: npm run test:rules (not part of npm test).

let env: RulesTestEnvironment;

const seeded = [
  "hints/h1",
  "counters/festival",
  "shares/sh1",
  "rewards/r1",
  "leaderboard/alice",
  "statuettes/S001",
  "brands/b1",
  "scans/sc1",
  "completions/alice_S001_bronze",
  "attendees/alice",
  "attendees/alice/statuettes/S001",
  "attendees/bob",
  "attendees/bob/statuettes/S001",
  "other/x1",
];
const publicPaths = ["hints/h1", "counters/festival", "shares/sh1", "rewards/r1"];
const serverOnlyPaths = [
  "statuettes/S001",
  "brands/b1",
  "scans/sc1",
  "completions/alice_S001_bronze",
  "other/x1",
];

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-hackstage",
    firestore: {
      rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"),
    },
  });
});

afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const path of seeded) await db.doc(path).set({ brandId: "b1", at: 1 });
  });
});

const anon = () => env.unauthenticatedContext().firestore();
const alice = () => env.authenticatedContext("alice").firestore();

describe("not signed in", () => {
  test.each(publicPaths)("reads %s", async (path) => {
    await assertSucceeds(anon().doc(path).get());
  });

  test("queries a brand's shares, newest first", async () => {
    await assertSucceeds(
      anon().collection("shares").where("brandId", "==", "b1").orderBy("at", "desc").get(),
    );
  });

  test.each([
    ...serverOnlyPaths,
    "leaderboard/alice",
    "attendees/alice",
    "attendees/alice/statuettes/S001",
  ])("cannot read %s", async (path) => {
    await assertFails(anon().doc(path).get());
  });

  test("cannot list the leaderboard", async () => {
    await assertFails(anon().collection("leaderboard").get());
  });
});

describe("signed in", () => {
  test.each(publicPaths)("reads %s", async (path) => {
    await assertSucceeds(alice().doc(path).get());
  });

  test("reads the leaderboard", async () => {
    await assertSucceeds(alice().collection("leaderboard").get());
  });

  test.each(serverOnlyPaths)("cannot read %s", async (path) => {
    await assertFails(alice().doc(path).get());
  });

  test("reads their own attendee document", async () => {
    await assertSucceeds(alice().doc("attendees/alice").get());
  });

  test("reads their own my statuette documents", async () => {
    await assertSucceeds(alice().collection("attendees/alice/statuettes").get());
  });

  test("cannot read another attendee's document", async () => {
    await assertFails(alice().doc("attendees/bob").get());
  });

  test("cannot read another attendee's my statuette documents", async () => {
    await assertFails(alice().collection("attendees/bob/statuettes").get());
  });

  test("cannot list all attendees", async () => {
    await assertFails(alice().collection("attendees").get());
  });
});

describe("creating the attendee document", () => {
  const carol = () => env.authenticatedContext("carol").firestore();
  const valid = { nickname: "Carol", ageBand: "25-34" };

  test.each(["18-24", "25-34", "35-44", "45+"])("the owner creates it with age band %s", async (ageBand) => {
    await assertSucceeds(carol().doc("attendees/carol").set({ nickname: "Carol", ageBand }));
  });

  test.each(["C", "x".repeat(16)])("nickname %s is accepted", async (nickname) => {
    await assertSucceeds(carol().doc("attendees/carol").set({ ...valid, nickname }));
  });

  test.each([
    ["an extra field", { ...valid, balance: 1000 }],
    ["no age band", { nickname: "Carol" }],
    ["no nickname", { ageBand: "25-34" }],
    ["a bad age band", { ...valid, ageBand: "18-25" }],
    ["an empty nickname", { ...valid, nickname: "" }],
    ["a 17 character nickname", { ...valid, nickname: "x".repeat(17) }],
    ["a nickname that is not a string", { ...valid, nickname: 42 }],
  ])("fails with %s", async (_, data) => {
    await assertFails(carol().doc("attendees/carol").set(data));
  });

  test("fails with another attendee's id", async () => {
    await assertFails(carol().doc("attendees/dave").set(valid));
  });

  test("fails when not signed in", async () => {
    await assertFails(anon().doc("attendees/carol").set(valid));
  });

  test("a second create fails", async () => {
    await assertSucceeds(carol().doc("attendees/carol").set(valid));
    await assertFails(carol().doc("attendees/carol").set(valid));
  });

  test("update fails", async () => {
    await assertFails(alice().doc("attendees/alice").update({ nickname: "Al" }));
  });

  test("delete fails", async () => {
    await assertFails(alice().doc("attendees/alice").delete());
  });
});

describe("every other client write fails", () => {
  test.each(seeded)("%s: create, update and delete", async (path) => {
    for (const db of [anon(), alice()]) {
      const created = db.doc(`${path.slice(0, path.lastIndexOf("/"))}/new`);
      await assertFails(created.set({ brandId: "b1" }));
      await assertFails(db.doc(path).set({ brandId: "b2" }));
      await assertFails(db.doc(path).update({ brandId: "b2" }));
      await assertFails(db.doc(path).delete());
    }
  });
});
