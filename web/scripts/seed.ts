// npm run seed -- [--demo <nickname>] [--dry-run]: puts the seeded festival (hackstage-2026-afr.15) in Firestore with
// the Admin SDK, the same database on every run. Against the emulator when FIRESTORE_EMULATOR_HOST is set.
import { parseArgs } from "node:util";
import { getFirestore } from "firebase-admin/firestore";
import { firebaseAdminApp } from "../lib/firebase-admin.ts";
import { checkSeed, demoDocuments, generateSeed, rankFor } from "./seed-data.ts";

const { values } = parseArgs({ options: { demo: { type: "string" }, "dry-run": { type: "boolean", default: false } } });
const now = new Date();
const seed = generateSeed(now);

const errors = checkSeed(seed);
if (errors.length) {
  console.error(`The seed's numbers do not hold; nothing written:\n  ${errors.join("\n  ")}`);
  process.exit(1);
}

const n = (x: number) => x.toLocaleString("en-US");
console.log("              scans  visitors  bronze silver  gold  videos  points given out");
for (const [id, c] of Object.entries(seed.counters))
  console.log(
    `${id.padEnd(10)} ${n(c.scans).padStart(9)} ${n(c.uniqueVisitors).padStart(9)} ${[c.completions.bronze, c.completions.silver, c.completions.gold].map((x) => n(x).padStart(6)).join(" ")} ${n(c.sharedVideos).padStart(7)} ${n(c.pointsGivenOut).padStart(17)}`,
  );
console.log(`Demo attendee on the leaderboard: #${n(rankFor(seed, 450))} with 450 points, #${n(rankFor(seed, 950))} with 950.`);

if (values["dry-run"]) {
  console.log("Dry run: nothing written.");
  process.exit(0);
}

const db = getFirestore(firebaseAdminApp());
console.log(`Writing to ${process.env.FIRESTORE_EMULATOR_HOST ? `the emulator at ${process.env.FIRESTORE_EMULATOR_HOST}` : "the project's Firestore"}.`);

// Find the demo attendee before anything is changed.
let demo: { id: string; docs: ReturnType<typeof demoDocuments> } | null = null;
if (values.demo !== undefined) {
  const found = await db.collection("attendees").where("nickname", "==", values.demo).get();
  if (found.size !== 1) {
    console.error(`${found.size} attendees have the nickname "${values.demo}"; need exactly one. Nothing written.`);
    process.exit(1);
  }
  const { id } = found.docs[0];
  demo = { id, docs: demoDocuments(seed, id, values.demo, now) };
}

// Remove the last seed and what a rehearsal wrote; real attendees keep their nickname and age band and start from zero.
for (const name of ["scans", "completions", "shares", "leaderboard", "hints", "statuettes", "brands", "counters", "rewards"])
  await db.recursiveDelete(db.collection(name));
const writer = db.bulkWriter();
for (const attendee of (await db.collection("attendees").get()).docs) {
  await db.recursiveDelete(attendee.ref.collection("statuettes"));
  const { nickname, ageBand } = attendee.data();
  writer.set(attendee.ref, { nickname, ageBand, ...(attendee.id === demo?.id ? demo.docs.attendee : {}) });
}

const put = (collection: string, docs: Record<string, object>) => {
  for (const [id, data] of Object.entries(docs)) writer.set(db.collection(collection).doc(id), data);
};
put("brands", seed.brands);
put("statuettes", seed.statuettes);
put("hints", seed.hints);
put("counters", seed.counters);
put("rewards", seed.rewards);
put("leaderboard", seed.leaderboard);
for (const share of seed.shares) writer.set(db.collection("shares").doc(), share);
if (demo) {
  put(`attendees/${demo.id}/statuettes`, demo.docs.statuettes);
  put("completions", demo.docs.completions);
  put("leaderboard", { [demo.id]: demo.docs.leaderboard });
}
await writer.close();

console.log(demo ? `Demo attendee "${values.demo}" (${demo.id}) set: 450 points, silver on Vega, bronze on Orion.` : "No demo attendee was set (run with --demo <nickname>).");
console.log(`Done in ${((Date.now() - now.getTime()) / 1000).toFixed(1)} s.`);
