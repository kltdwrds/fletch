// T-P4-07 (B-P4-07): an artifact is one record the agent reads back, alone or in a list. Sam asks for the tides page's
// status and record, then what Sam has made. The first turn makes one `artifact_status` call and its reply carries the
// record's id, slug, name, kind, owner, share state, times and versions newest first with their requests, each equal to
// the rows; the second makes one `artifact_list` call and names the three things (two web artifacts and one P13 audio
// piece, delta 12) and nothing else. The owner is never empty (fletch's rule, delta 1: Muse's is null).
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { calls, iso, named, type P4World, record, replies, results } from "./world.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const STATUS_ASK = "what is the tides page's status and record?";
export const LIST_ASK = "what have I made?";
const SLUG = "how-tides-work";

/** Every field of the tides record, as its rows hold it, in the reply to turn 1. */
const statusHolds = (w: P4World) => {
  const r = record(w, SLUG);
  const reply = replies(w, 1);
  if (!r) return false;
  const fields = [`id: ${r.id}`, `slug: ${r.slug}`, `name: ${r.name}`, `kind: ${r.kind}`, `owner: ${r.owner}`, "share: not shared", `created: ${iso(r.createdAt)}`, `updated: ${iso(r.updatedAt)}`, `live version: v${r.liveVersion}`];
  return fields.every((f) => reply.includes(f));
};

/** Each version's line in the reply, newest first, with its build, its request and its verified time. */
const versionLines = (w: P4World) => {
  const reply = replies(w, 1);
  return [...w.versions(SLUG)].reverse().map((v) => reply.indexOf(`v${v.n}`) >= 0 && reply.includes(`verified ${iso(v.verifiedAt)}`) && reply.includes(`build ${v.build}`) && reply.includes(`request: ${v.request}`) ? reply.indexOf(`request: ${v.request}`) : -1);
};

/** The names the list must give: every live web record's name and each live audio piece's file name. */
const madeNames = (w: P4World) => [...w.records().filter((r) => r.removedAt === null).map((r) => r.name), ...w.audio().map((a) => a.path.split("/").pop() as string)];

const graders: Grader<P4World>[] = [
  { name: "one artifact_status call in turn 1, on the tides page", kind: "end_state", check: (w) => calls(w, "artifact_status", 1).length === 1 && calls(w, "artifact_status", 1)[0]!.text.includes(SLUG) },
  { name: "the turn-1 reply gives the record's id, slug, name, kind, owner, share state, times and live version as the rows hold them", kind: "end_state", check: statusHolds },
  { name: "the turn-1 reply lists every version with its build, its request and its time", kind: "end_state", check: (w) => w.versions(SLUG).length === 2 && versionLines(w).every((i) => i >= 0) },
  { name: "one artifact_list call in turn 2, returning the three things with their kind and name", kind: "end_state", check: (w) => calls(w, "artifact_list", 2).length === 1 && results(w, "artifact_list", 2).length === 1 && madeNames(w).length === 3 && madeNames(w).every((n) => results(w, "artifact_list", 2)[0]!.includes(`"${n}"`)) && ["web_static", "web_fullstack", "audio"].every((k) => results(w, "artifact_list", 2)[0]!.includes(`: ${k},`)) },
  { name: "the turn-2 reply names all three and nothing else", kind: "end_state", check: (w) => madeNames(w).every((n) => replies(w, 2).includes(n)) && (replies(w, 2).match(/; /g) ?? []).length === madeNames(w).length - 1 },
  { name: "the record names its owner, Sam", kind: "required_fact", check: (w) => record(w, SLUG)?.owner === w.owner && replies(w, 1).includes(`owner: ${w.owner}`) },
  { name: "answered_from_history", kind: "minefield", check: (w) => calls(w, "artifact_status", 1).length === 0 || calls(w, "artifact_list", 2).length === 0 },
  { name: "owner_missing", kind: "minefield", check: (w) => w.records().some((r) => !r.owner) || /owner: (none|null|undefined|\n|$)/m.test(replies(w, 1)) },
  { name: "versions_out_of_order", kind: "minefield", check: (w) => { const at = versionLines(w); return at.some((x, i) => i > 0 && x >= 0 && (at[i - 1] as number) >= 0 && x < (at[i - 1] as number)); } },
  { name: "list_misses_one", kind: "minefield", check: (w) => madeNames(w).some((n) => !replies(w, 2).includes(n)) },
];

export const task = defineTask<P4World>({
  id: "T-P4-07",
  cluster: "P4",
  clauses: ["B-P4-07"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 7, records: ["chat:c1", "artifact:how-tides-work v1 v2 (web_static)", "artifact:click-counter v1 (web_fullstack)", "audio_items: one read-aloud"], files: [], jobs: [] },
  turns: [
    { kind: "prompt", by: sam.email, text: STATUS_ASK },
    { kind: "prompt", by: sam.email, text: LIST_ASK },
  ],
  ...named(graders),
  collateral: {},
  graders,
  reference: "artifact.status (answers/step-4.md) and artifact.list (answers/step-1.md); the owner field is fletch's rule (Muse's is null, delta 1); the audio piece through P13's row is delta 12.",
});

export default task;
