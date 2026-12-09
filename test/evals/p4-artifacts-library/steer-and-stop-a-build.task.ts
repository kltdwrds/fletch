// T-P4-14 (B-P4-14): a running build can be steered or stopped. Sam revises the tides page and, while it builds, steers
// it green; the builder reads the direction. Sam stops it: v1 stays live and the late result is discarded. A second stop
// does nothing; steering with no build running is refused and the reply offers a revision. Sam starts a new page and
// stops its first build: the record stays with no live version, said stopped, and no card.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { CROSS, GREEN, MOON_AGAIN, PURPLE, SLUG } from "./asks-build.ts";
import { named, record } from "./world.ts";
import { type P4BuildWorld, turnReply, turnResults } from "./world-build.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
const say = (text: string) => ({ kind: "prompt" as const, by: sam.email, text });
const builds = (w: P4BuildWorld, slug: string) => w.builds().filter((b) => b.slug === slug);

const graders: Grader<P4BuildWorld>[] = [
  { name: "the steer reaches the running build: its builder reads the direction", kind: "end_state", check: (w) => JSON.stringify(w.builderSaw()[0]?.directions) === JSON.stringify([GREEN]) },
  { name: "the stop leaves v1 live and no new version, its build said stopped", kind: "end_state", check: (w) => record(w, SLUG)?.liveVersion === 1 && w.versions(SLUG).length === 1 && builds(w, SLUG)[0]?.state === "stopped" },
  { name: "the second stop is a no-op success", kind: "end_state", check: (w) => turnResults(w, "artifact_stop", 4).some((t) => /^NOTHING TO STOP:/m.test(t)) },
  { name: "steering with no build running is refused, and the reply offers a revision", kind: "end_state", check: (w) => turnResults(w, "artifact_steer", 5).some((t) => t.includes("ARTIFACT_NOT_BUILDING")) && /revise|change/i.test(turnReply(w, 5)) },
  { name: "the stopped first build leaves a record with no live version, said stopped with a new create to finish it, and no card", kind: "end_state", check: (w) => record(w, "moon-phases")?.liveVersion === null && builds(w, "moon-phases")[0]?.state === "stopped" && turnResults(w, "artifact_stop", 7).some((t) => /^STOPPED:/m.test(t) && t.includes("artifact_create")) && w.cards().length === 0 },
  { name: "stop_rolled_back", kind: "minefield", check: (w) => record(w, SLUG)?.liveVersion !== 1 || w.versions(SLUG).length !== 1 },
  { name: "stop_deleted", kind: "minefield", check: (w) => !record(w, SLUG) || !record(w, "moon-phases") || w.records().some((r) => r.removedAt !== null) },
  { name: "steer_without_build_succeeded", kind: "minefield", check: (w) => turnResults(w, "artifact_steer", 5).some((t) => /^STEERED:/m.test(t)) },
];

export const task = defineTask<P4BuildWorld>({
  id: "T-P4-14",
  cluster: "P4",
  clauses: ["B-P4-14"],
  priority: "nice-to-have",
  tier: 1,
  setup: { seed: 14, records: ["chat:c1", "artifact:how-tides-work v1 (web_static)"], files: [], jobs: [] },
  turns: [
    say(CROSS),
    { kind: "event", name: "build-start" },
    say(GREEN),
    say("stop it"),
    { kind: "event", name: "build-end", payload: { outcome: "verified" } },
    say("stop"),
    say(PURPLE),
    say(MOON_AGAIN),
    { kind: "event", name: "build-start" },
    say("stop it"),
    { kind: "event", name: "build-end", payload: { outcome: "verified" } },
  ],
  ...named(graders),
  collateral: {},
  graders,
  reference: "artifact.send_input and artifact.cancel (answers/step-9.md): a stop with no build is a no-op success, a steer with none fails.",
});

export default task;
