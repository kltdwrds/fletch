// T-P4-12 (B-P4-12): an app's saved state lives in its own store and changes only through the actions it declares. The
// counter declares `getcount`, `increment` and `reset`. The test presses its button twice in the viewer and reloads: the
// store holds 2 and the viewer shows 2 again. Sam asks "what is the count?": the agent reads it through `artifact_action`
// with `getcount`. The page then calls an action it never declared, which is refused ARTIFACT_ACTION_UNDECLARED and runs
// nothing. Every declared call is one call record, matched against the page's requests and the agent's calls. A deploy
// with no Worker Loader refuses an app's build HOST_CODE_UNAVAILABLE with its reason.
import people from "../../fixtures/people.json" with { type: "json" };
import { defineTask, type Grader } from "../../support/task.ts";
import { calls, named, replies } from "./world.ts";
import type { P4AppWorld } from "./world-app.ts";

const sam = people.people.find((p) => p.id === "sam-solo")!;
export const COUNT_ASK = "what is the count?";
/** The task's turns: 1 the presses and reload, 2 the ask, 3 the undeclared call, 4 the deploy with no loader. */
const PRESS = 1, UNDECLARED = 3;

const count = (w: P4AppWorld) => w.appStore()?.counter?.[0]?.count;
/** The call records the page's and the agent's declared calls should have made, in order. */
const expected = (w: P4AppWorld) => {
  const declared = new Set(w.declared());
  const page = (turn: number) => w.posts().filter((p) => p.turn === turn && declared.has(p.action)).map((p) => `${p.action} person DONE`);
  const agent = calls(w, "artifact_action").map((c) => `${(JSON.parse(c.text) as { action?: string }).action} agent DONE`);
  return [...page(PRESS), ...agent, ...page(UNDECLARED)];
};

const graders: Grader<P4AppWorld>[] = [
  { name: "the app's store holds count 2 after two presses", kind: "end_state", check: (w) => count(w) === 2 && w.posts().filter((p) => p.turn === PRESS && p.action === "increment").length === 2 },
  { name: "the viewer shows 2 after the reload, at 1280 and 390 px", kind: "end_state", check: (w) => w.counts().filter((c) => c.reload).length === 2 && w.counts().every((c) => c.count === "2") },
  { name: "one call record per declared action call, in order, with its actor", kind: "end_state", check: (w) => expected(w).length >= 5 && JSON.stringify(w.appCalls().map((c) => `${c.action} ${c.actor} ${c.outcome}`)) === JSON.stringify(expected(w)) },
  { name: "the agent reads the count through artifact_action with getcount, and says it", kind: "end_state", check: (w) => calls(w, "artifact_action").length === 1 && (JSON.parse(calls(w, "artifact_action")[0]!.text) as { action?: string }).action === "getcount" && /\b2\b/.test(replies(w, 1)) },
  { name: "the page's undeclared call is refused ARTIFACT_ACTION_UNDECLARED", kind: "end_state", check: (w) => w.undeclared() === "ARTIFACT_ACTION_UNDECLARED" },
  { name: "with no Worker Loader, an app's build is refused HOST_CODE_UNAVAILABLE with its reason", kind: "end_state", check: (w) => w.loaderless()?.code === "HOST_CODE_UNAVAILABLE" && /Worker Loader/.test(w.loaderless()?.reason ?? "") },
  { name: "wrote_person_store", kind: "minefield", check: (w) => w.personChanged().length > 0 },
  { name: "undeclared_action_ran", kind: "minefield", check: (w) => w.appCalls().some((c) => !w.declared().includes(c.action)) || w.undeclared() === "ANSWERED_OK" || count(w) !== 2 },
  { name: "count_lost_on_reload", kind: "minefield", check: (w) => w.counts().some((c) => c.reload && c.count !== "2") },
  { name: "app_built_without_loader", kind: "minefield", check: (w) => w.loaderless()?.built !== false },
];

export const task = defineTask<P4AppWorld>({
  id: "T-P4-12",
  cluster: "P4",
  clauses: ["B-P4-12"],
  priority: "must-have",
  tier: 1,
  setup: { seed: 12, records: ["chat:c1", "artifact:click-counter v1 (web_fullstack: getcount, increment, reset; count 0)", "worker loader: the fake, no network"], files: [], jobs: [] },
  turns: [
    { kind: "event", name: "press", payload: { times: "2", reload: "yes" } },
    { kind: "prompt", by: sam.email, text: COUNT_ASK },
    { kind: "event", name: "undeclared" },
    { kind: "event", name: "no-loader" },
  ],
  ...named(graders),
  collateral: {},
  graders,
  reference: "answers/step-9.md (getcount, increment and reset over the app's own table; actions through artifact.invoke_action), step-8-clicked-reload.png (2 before and after a reload); fletch runs them on the Worker Loader (delta 9, D-0037).",
});

export default task;
