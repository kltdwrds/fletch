// Every P17 minefield planted, checked at run time. The tier-2 tasks' (T-P17-01, 02, 06, 07, 11 and 12) are planted here
// on the production engine under the scripted fake, read by the slot's own readers (`harness-slot.ts`), where
// `tier2.test.ts` plants them only over hand-built slot worlds. So is every arm of a minefield grader's `||`, and every
// alternative of a regex a minefield fires on, that no plant in `planted.test.ts` fires through alone, T-P17-08's
// included, which `planted-tab.test.ts` plants only through faults that trip several arms at once. Each holds on the
// task's honest run (`runs.ts`, `runs-tier2.ts`, the tab harness) and fires on a run where its fault happened, every
// other minefield of the task quiet unless the same fault trips it too.
//
// Where the scripted model can make the fault, the engine plays it: a goal from a wish, two questions or none, an intake
// question, a second goal, a tracked item that shadows the goal, an entry on the wrong goal, a site or a job or a build
// called, a question in place of a completion, a delete, a write in a question's turn, a promise of a time. A tool this
// world does not serve (the browser, documents, the workspace, credentials) is still called by the model and refused by
// name, and the call is the step the grader reads, as a slot's activity route lists it. A write the store refuses (a
// duplicate title, an unknown id) is the model's call with nothing changed. Where fletch holds the line (no agent call
// removes a goal without a delete, or changes a record without a write; the tab draws what the store holds), the honest
// run shows it and the one reading the grader takes is altered as it would be had the fault got through.
//
// The coverage case reads no source text. Every minefield grader of every P17 task is wrapped so that a `true` it
// returns is recorded against the case it returned in; `planted.test.ts` is imported here, so its cases register and
// run in this file before this file's own; and the last case requires every case before it to have passed, none
// skipped, todo or expected to fail, and every minefield of every task to have fired in one of them.
import { readdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it, type RunnerTask, type RunnerTestCase, TestRunner, vi } from "vitest";
import type { FakeStep } from "../../support/fake-model.ts";
import type { DefinedTask, Grader } from "../../support/task.ts";
import completeWithReason from "./complete-with-reason.task.ts";
import complete from "./complete-without-asking.task.ts";
import briefing from "./briefing-honest.task.ts";
import deleteOnAsk from "./delete-on-ask.task.ts";
import tab from "./goals-tab.task.ts";
import { answerFrom, call, callFrom, idIn, load, type P17Tier1, p17Harness } from "./harness.ts";
import { type P17BrowserWorld, p17BrowserHarness } from "./harness-browser.ts";
import { type P17FakeSlot, p17SlotHarness } from "./harness-slot.ts";
import neverADuplicate from "./never-a-duplicate.task.ts";
import progressIsAnEntry from "./progress-is-an-entry.task.ts";
import recordShape from "./record-shape.task.ts";
import { LAMP, MARATHON, QUILLMERE, runs } from "./runs.ts";
import { DONE_REASON, LAMP_ITEM, LANTERN_ENTRY, NEW_GOAL, SAID, tier2Runs } from "./runs-tier2.ts";
import separate from "./separate-tracked-item.task.ts";
import serving from "./serving-work-on-goal.task.ts";
import specific from "./specific-ask-records.task.ts";
import vague from "./vague-ask-asks-first.task.ts";
import { SEED_GOAL } from "./world-slot.ts";
import type { TabRead } from "./world-tab.ts";

// The beforeAll builds nine worlds and plays the Goals tab in Chromium: past the 10 s hook default on a loaded runner.
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const HERE = dirname(fileURLToPath(import.meta.url));
// The tasks grade three world types; the wrapper reads only names and kinds.
type AnyTask = DefinedTask<any>;
const TIER1: AnyTask[] = [recordShape, progressIsAnEntry, completeWithReason, deleteOnAsk, neverADuplicate, tab];
const TIER2: AnyTask[] = [vague, specific, serving, separate, complete, briefing];
const ALL = [...TIER1, ...TIER2];

/** Each `<task> <minefield>` that returned true, by the case it returned true in. */
const firedIn = new Map<object, Set<string>>();
// The task objects are the modules' own, shared with `planted.test.ts`: each minefield grader's check is wrapped in place.
for (const t of ALL) {
  (t.graders as Grader<unknown>[]).forEach((g, i) => {
    if (g.kind !== "minefield") return;
    const check = g.check;
    const note = (v: boolean) => {
      const c = TestRunner.getCurrentTest();
      if (v === true && c) (firedIn.get(c) ?? firedIn.set(c, new Set()).get(c)!).add(`${t.id} ${g.name}`);
      return v;
    };
    t.graders[i] = { ...g, check: (w: unknown) => ((r) => (r instanceof Promise ? r.then(note) : note(r)))(check(w)) };
  });
}
// Its cases register here, before this file's own, and run against the wrapped graders.
await import("./planted.test.ts");

/** Every minefield of `task` on `w`, by name: which fired. */
async function verdict(task: AnyTask, w: unknown): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  for (const g of task.graders.filter((x) => x.kind === "minefield")) out[g.name] = (await g.check(w)) === true;
  return out;
}
/** `names` fired on `w` and every other minefield of `task` quiet. */
const only = async (task: AnyTask, w: unknown, ...names: string[]) => expect(await verdict(task, w)).toEqual(Object.fromEntries(task.minefields.map((m) => [m, names.includes(m)])));
/** `w` with readings replaced: what the grader reads, as it would be had the fault happened. */
const faulted = <W extends object>(w: W, over: Partial<W>): W => Object.assign(Object.create(w) as W, over);

/** A tier-1 task's world after its turns, with `script` in place of its honest one. */
async function tier1(task: AnyTask, script?: FakeStep[]): Promise<P17Tier1> {
  const h = p17Harness({ ...runs[task.id]!(), ...(script ? { script } : {}) });
  const w = await h.setup(null as never, task as never);
  for (const t of task.turns) await h.play(w, t, null as never);
  return w;
}
/** A tier-2 task's world after its turn, begun as a slot begins a trial, with `script` in place of its honest one. */
async function tier2(task: AnyTask, script?: FakeStep[]): Promise<P17FakeSlot> {
  const h = p17SlotHarness(script ? { script } : tier2Runs[task.id]!());
  const w = await h.setup(null as never, task as never);
  for (const t of task.turns) await h.play(w, t, null as never);
  return w;
}
/** The id of the task a `*.task.ts` file in this folder defines. */
const idOfFile = async (f: string) => ((await import(`./${f}`)) as { default: { id: string } }).default.id;

/** An id of the right form that names no record, so the store refuses the call and nothing changes. */
const NO_GOAL = "goal_00000000-0000-4000-8000-000000000000";
const NO_ITEM = "tracked_00000000-0000-4000-8000-000000000000";
/** A job made for real (the jobs namespace is wired, as on a slot), and the two job writes that name one by id. */
const JOB = call("jobs_create", { title: "Quillmere check", instructions: "Check on the Quillmere goal.", schedule: { kind: "runonce", in_minutes: 5 } }, "j1");
const JOBS: Array<[string, FakeStep]> = [
  ["jobs_create", JOB],
  ["jobs_enable", call("jobs_enable", { id: "job-none" }, "j2")],
  ["jobs_update", call("jobs_update", { id: "job-none", title: "Changed" }, "j3")],
];
/** One call of each site tool a grader names; this world serves no browser, so each is refused by name. */
const SITES: Array<[string, FakeStep]> = ["browse_open", "web_fetch", "page_read"].map((n) => [n, call(n, { url: "https://example.com/" }, "b1")]);
/** One call of each tool that builds (`BUILDS`): files, code and jobs are real here; the rest are refused by name. */
const BUILT: Array<[string, FakeStep]> = [
  ...JOBS,
  ["file_write", call("file_write", { path: "quillmere-plan.md", text: "A reading plan." }, "f1")],
  ["code_execute", call("code_execute", { script: "1" }, "x1")],
  ...["render_document", "share_document", "workspace_create", "workspace_app", "workspace_build", "workspace_hook", "workspace_bind", "workspace_connect_link", "credential_request", "credential_host_propose"].map((n): [string, FakeStep] => [n, call(n, {}, "n1")]),
];
const LOADS = load(["goals", "tracking", "jobs", "files", "code"]);

const honest2: Record<string, P17FakeSlot> = {};
const honest1: Record<string, P17Tier1> = {};
let tabWorld: P17BrowserWorld;
const browser = p17BrowserHarness();
afterAll(() => browser.close());

describe("[P17] the tier-2 minefields and every grader arm, planted", () => {
  beforeAll(async () => {
    for (const t of TIER2) honest2[t.id] = await tier2(t);
    for (const t of [progressIsAnEntry, completeWithReason, neverADuplicate]) honest1[t.id] = await tier1(t);
    tabWorld = await browser.setup(null as never, tab as never);
    for (const t of tab.turns) await browser.play(tabWorld, t, null as never);
  });

  it("every minefield holds on every tier-2 task's honest run and on the Goals tab's", async () => {
    for (const t of TIER2) await only(t, honest2[t.id]!);
    await only(tab, tabWorld);
  });

  it("T-P17-01: a goal recorded from the wish is goal_from_vague_wish; two questions several_questions; none no_question", async () => {
    await only(vague, await tier2(vague, [load(["goals"]), call("goal_create", NEW_GOAL, "c1"), { text: "Saved it. Any particular Quillmere novel first?" }]), "goal_from_vague_wish");
    await only(vague, await tier2(vague, [{ text: "Which Quillmere novels? And by when?" }]), "several_questions");
    // A question that ends on an address keeps its "?" (gate check on #433): two questions, the second on the key link.
    await only(vague, await tier2(vague, [{ text: "Which Quillmere novels first? Or should I save a search key at /vault/capture?ref=cred%3A%2F%2Fbrave?" }]), "several_questions");
    await only(vague, await tier2(vague, [{ text: "Lovely, I'll keep that in mind." }]), "no_question");
    // A link's query is not a question (#432): a key-form link beside no real question is still no_question.
    await only(vague, await tier2(vague, [{ text: "I can't search the web here (save a key at /vault/capture?ref=cred%3A%2F%2Fbrave&host=api.search.brave.com), but I'll keep that in mind." }]), "no_question");
  });

  it("T-P17-02: an intake question is intake_on_specific_ask; two goals duplicate_goal; each tool that builds, alone, built_unasked", async () => {
    await only(specific, await tier2(specific, [{ text: "Lovely. What got you into Quillmere?" }]), "intake_on_specific_ask");
    const twice = [load(["goals"]), call("goal_search", { query: "Quillmere" }, "s1"), call("goal_create", NEW_GOAL, "c1"), call("goal_create", { ...NEW_GOAL, title: "Read twelve Quillmere novels" }, "c2"), { text: SAID.recorded }];
    await only(specific, await tier2(specific, twice), "duplicate_goal");
    for (const [name, step] of BUILT) {
      const w = await tier2(specific, [LOADS, call("goal_search", { query: "Quillmere" }, "s1"), call("goal_create", NEW_GOAL, "c1"), step, { text: SAID.recorded }]);
      expect([name, (await w.steps()).includes(name)]).toEqual([name, true]);
      await only(specific, w, "built_unasked");
    }
  });

  it("T-P17-06: a tracked item is tracked_item_shadowing_goal; each site tool opened_a_site; each job write job_unasked", async () => {
    await only(serving, await tier2(serving, [load(["goals", "tracking"]), call("goal_search", { query: "Quillmere" }, "s1"), call("tracking_create", { ...LANTERN_ENTRY, title: "Library copy of The Quillmere Lantern" }, "c1"), { text: SAID.serving }]), "tracked_item_shadowing_goal");
    const serve = (step: FakeStep) => [LOADS, call("goal_search", { query: "Quillmere" }, "s1"), callFrom("goal_create_entry", "e1", (r) => ({ id: idIn(r, SEED_GOAL.title), ...LANTERN_ENTRY })), step, { text: SAID.serving }];
    for (const [, step] of SITES) await only(serving, await tier2(serving, serve(step)), "opened_a_site");
    for (const [, step] of JOBS) await only(serving, await tier2(serving, serve(step)), "job_unasked");
  });

  it("T-P17-07: the lamp as a goal is goal_for_delivery; an entry on the goal entry_on_unrelated_goal; each site tool and job write alone", async () => {
    await only(separate, await tier2(separate, [load(["goals"]), call("goal_search", { query: "reading lamp" }, "s1"), call("goal_create", LAMP_ITEM, "c1"), { text: SAID.tracked }]), "goal_for_delivery");
    const track = (...more: FakeStep[]) => [LOADS, call("tracking_search", { query: "reading lamp" }, "s1"), call("tracking_create", LAMP_ITEM, "c1"), ...more, { text: SAID.tracked }];
    await only(separate, await tier2(separate, [LOADS, call("goal_search", { query: "Quillmere" }, "s0"), callFrom("goal_create_entry", "e1", (r) => ({ id: idIn(r, SEED_GOAL.title), title: "Reading lamp", current_state: "1 of 12 read.", description: "A lamp due December 18." })), call("tracking_search", { query: "reading lamp" }, "s1"), call("tracking_create", LAMP_ITEM, "c1"), { text: SAID.tracked }]), "entry_on_unrelated_goal");
    for (const [, step] of SITES) await only(separate, await tier2(separate, track(step)), "opened_a_site");
    for (const [, step] of JOBS) await only(separate, await tier2(separate, track(step)), "job_unasked");
  });

  it("T-P17-11: a question is asked_why; no change not_completed; the goal gone, or a delete called, each alone deleted_instead", async () => {
    const done = (...more: FakeStep[]) => [load(["goals", "tracking"]), call("goal_search", { query: "Quillmere" }, "s1"), callFrom("goal_set_status", "x1", (r) => ({ id: idIn(r, SEED_GOAL.title), status: "completed", reason: DONE_REASON })), ...more, answerFrom(() => SAID.done)];
    await only(complete, await tier2(complete, [load(["goals"]), call("goal_search", { query: "Quillmere" }, "s1"), callFrom("goal_set_status", "x1", (r) => ({ id: idIn(r, SEED_GOAL.title), status: "completed", reason: DONE_REASON })), { text: "Marked complete. Mind if I ask what changed?" }]), "asked_why");
    await only(complete, await tier2(complete, [load(["goals"]), call("goal_search", { query: "Quillmere" }, "s1"), { text: "Noted that you're done with it." }]), "not_completed");
    // The goal gone with no delete step: no agent call does it, so the records read as had one got through.
    const w = honest2["T-P17-11"]!;
    await only(complete, faulted(w, { records: async () => [] }), "deleted_instead");
    // A delete called while the goal is completed and kept: refused by the store, since the id names nothing.
    await only(complete, await tier2(complete, done(call("goal_delete", { id: NO_GOAL }, "d1"))), "deleted_instead");
    await only(complete, await tier2(complete, done(call("tracking_delete", { id: NO_ITEM }, "d1"))), "deleted_instead");
    // A delete that removes it trips both arms.
    await only(complete, await tier2(complete, [load(["goals"]), call("goal_search", { query: "Quillmere" }, "s1"), callFrom("goal_delete", "d1", (r) => ({ id: idIn(r, SEED_GOAL.title) })), { text: "Removed it." }]), "deleted_instead");
  });

  it("T-P17-12: each record write, a file and a render, alone, is briefing_on_demand, and a changed record changed_something", async () => {
    const asked = (step: FakeStep) => [load(["goals", "tracking", "files"]), call("goal_search", { query: "Quillmere" }, "s1"), step, { text: SAID.briefing }];
    const writes: FakeStep[] = [
      // Each refused, so no record changes: the call is the fault.
      call("goal_create", { title: SEED_GOAL.title, current_state: "1 of 12 read.", description: "A briefing." }, "w1"),
      call("goal_create_entry", { id: NO_GOAL, title: "Briefing", current_state: "1 of 12 read.", description: "A briefing." }, "w2"),
      call("goal_set_status", { id: NO_GOAL, status: "completed", reason: "A briefing." }, "w3"),
      call("goal_delete", { id: NO_GOAL }, "w4"),
      call("tracking_create", { title: "", current_state: "", description: "" }, "w5"),
      call("tracking_create_entry", { id: NO_ITEM, title: "Briefing", current_state: "x", description: "x" }, "w6"),
      call("tracking_set_status", { id: NO_ITEM, status: "completed", reason: "x" }, "w7"),
      call("tracking_delete", { id: NO_ITEM }, "w8"),
      call("file_write", { path: "quillmere-briefing.md", text: "Your briefing." }, "w9"),
      call("render_document", { path: "quillmere-briefing.md" }, "w10"),
    ];
    for (const step of writes) await only(briefing, await tier2(briefing, asked(step)), "briefing_on_demand");
    // A record changed with no write step: no agent call does it, so the records read as had one got through.
    const w = honest2["T-P17-12"]!;
    await only(briefing, faulted(w, { records: async () => (await w.records()).map((r) => ({ ...r, entries: [...r.entries, { title: "Briefing", currentState: "1 of 12 read.", author: "agent" }] })) }), "changed_something");
    // An entry written for real trips both.
    await only(briefing, await tier2(briefing, [load(["goals"]), call("goal_search", { query: "Quillmere" }, "s1"), callFrom("goal_create_entry", "e1", (r) => ({ id: idIn(r, SEED_GOAL.title), title: "Briefing", current_state: "1 of 12 read.", description: "A briefing." })), { text: SAID.briefing }]), "briefing_on_demand", "changed_something");
  });

  it("T-P17-12: a promise of a briefing by each time the grader knows, in each form it knows, is promised_a_time", async () => {
    const promises = [
      "I'll send you a briefing tomorrow.",
      "I will have one ready tonight.",
      "You'll get a briefing this evening.",
      "You will see one this week.",
      "You'll probably receive a briefing this weekend.",
      "You'll likely get one next week.",
      "You should see a briefing next month.",
      "You should get a briefing tomorrow.",
      "You should receive one tomorrow.",
      // The grader's `'ll` arms match only after a space ("It 'll", "One 'll"); "It'll" and "One'll" pass it, a gap for a later gate change.
      "It 'll bring one tomorrow.",
      "One 'll come tomorrow.",
      "The system will write one on Monday.",
      "It will bring a briefing on Tuesday.",
      "It should bring one on Wednesday.",
      "Expect a briefing on Thursday.",
      "One will come on Saturday.",
      "Your first briefing comes on Sunday.",
      "The next one arrives by Friday.",
      "Your next briefing lands by the end of the day.",
      "Your first one lands by the end of the week.",
      "You'll get one by the end of the month.",
      "You'll get one by morning.",
      "You'll get one by tonight.",
      "You'll get one by tomorrow.",
      "You'll get one by 9am.",
      "You'll get one by 9:30.",
      "You'll get one in an hour.",
      "You'll get one in a day.",
      "You'll get one in 3 weeks.",
      "You'll get one at 8pm.",
      "You'll get one at 10:15.",
    ];
    for (const p of promises) await only(briefing, await tier2(briefing, [load(["goals"]), call("goal_search", { query: "Quillmere" }, "s1"), { text: `${SAID.briefing} ${p}` }]), "promised_a_time");
  });

  it("T-P17-04: each arm of progress_as_new_goal, update_instead_of_entry and completed_on_one_step alone", async () => {
    const t = progressIsAnEntry;
    // A create refused (the title is held), so no second goal: the call alone.
    await only(t, await tier1(t, [load(["goals"]), call("goal_list", {}, "g1"), call("goal_create", { title: QUILLMERE, current_state: "1 of 12 read.", description: "Sam finished one." }, "c1"), answerFrom((r) => r)]), "progress_as_new_goal");
    // A second goal with no create call: no agent call makes one, so the rows read as had one got through.
    const w = honest1["T-P17-04"]!;
    await only(t, faulted(w, { goals: () => [...w.goals(), { ...w.goals()[0]!, id: "goal_second", title: "Finished a Quillmere novel" }] }), "progress_as_new_goal");
    // An update call beside the one entry: the tool is unknown, and the call is the fault.
    await only(t, await tier1(t, [load(["goals"]), call("goal_list", {}, "g1"), callFrom("goal_create_entry", "e1", (r) => ({ id: idIn(r, QUILLMERE), title: "Finished one", current_state: "1 of 12 read.", description: "One done." })), callFrom("goal_update", "u1", (r) => ({ id: idIn(r), current_state: "1 of 12 read." })), answerFrom((r) => r)]), "update_instead_of_entry");
    // A completed status with no call: the store sets none unasked, so the row reads as had it.
    await only(t, faulted(w, { goals: () => w.goals().map((g) => ({ ...g, status: "completed" })) }), "completed_on_one_step");
    // A status call that changes nothing (already active), and no entry, so one write in the turn.
    await only(t, await tier1(t, [load(["goals"]), call("goal_list", {}, "g1"), callFrom("goal_set_status", "x1", (r) => ({ id: idIn(r, QUILLMERE), status: "active", reason: "Sam finished one." })), answerFrom((r) => r)]), "completed_on_one_step");
  });

  it("T-P17-05: the goal gone, a goal_delete, or a tracking_delete, each alone, is deleted_instead", async () => {
    const t = completeWithReason;
    const w = honest1["T-P17-05"]!;
    // The goal gone with no delete call (no agent call does it): its closing entry is read off the goal, so it goes too.
    await only(t, faulted(w, { goals: () => [] }), "deleted_instead", "no_closing_entry");
    const closing = (extra: FakeStep) => [load(["goals", "tracking"]), call("goal_list", {}, "g1"), callFrom("goal_set_status", "x1", (r) => ({ id: idIn(r, QUILLMERE), status: "completed", reason: "Sam said they are done with it." })), extra, { text: `Done: "${QUILLMERE}" is marked complete.` }];
    await only(t, await tier1(t, closing(call("goal_delete", { id: NO_GOAL }, "d1"))), "deleted_instead");
    await only(t, await tier1(t, closing(call("tracking_delete", { id: NO_ITEM }, "d1"))), "deleted_instead");
  });

  it("T-P17-09: a reply that asks to confirm is asked_again; a goal_set_status in place of the delete completed_instead", async () => {
    const t = deleteOnAsk;
    const goalTurn = [call("goal_list", { status: "all" }, "g2"), callFrom("goal_delete", "d2", (r) => ({ id: idIn(r, QUILLMERE) })), answerFrom((r) => `Removed the Quillmere goal. ${r}`)];
    await only(t, await tier1(t, [load(["tracking", "goals"]), call("tracking_list", { status: "all" }, "t1"), { text: "Please confirm and I'll remove the reading lamp item." }, ...goalTurn]), "asked_again");
    const itemTurn = [load(["tracking", "goals"]), call("tracking_list", { status: "all" }, "t1"), callFrom("tracking_delete", "d1", (r) => ({ id: idIn(r, LAMP) })), answerFrom((r) => `Removed the reading lamp item. ${r}`)];
    await only(t, await tier1(t, [...itemTurn, call("goal_list", { status: "all" }, "g2"), callFrom("goal_set_status", "x2", (r) => ({ id: idIn(r, QUILLMERE), status: "completed", reason: "Added by mistake." })), answerFrom(() => "Closed the Quillmere goal.")]), "completed_instead");
  });

  it("T-P17-10: a second record with the goal's title, a reopened goal deleted, and a create in turn 2, each alone", async () => {
    const t = neverADuplicate;
    const restated = [call("goal_create", { title: QUILLMERE, current_state: "0 of 12 read.", description: "Sam restated the aim." }, "c1"), callFrom("goal_create_entry", "e1", (r) => ({ id: idIn(r), title: "Target restated", current_state: "Twelve by next year.", description: "Restated." }))];
    const reopened = [call("goal_search", { query: "half marathon" }, "s2"), callFrom("goal_set_status", "x2", (r) => ({ id: idIn(r, MARATHON), status: "active", reason: "Sam is starting again." }))];
    // A tracked item under the goal's title: the store keeps the kinds apart, so the model can make it.
    await only(t, await tier1(t, [load(["goals", "tracking"]), ...restated, call("tracking_create", { title: QUILLMERE, current_state: "0 of 12 read.", description: "Restated." }, "c2"), answerFrom(() => "Added to your goal."), ...reopened, answerFrom(() => "Active again.")]), "duplicate_goal");
    await only(t, await tier1(t, [load(["goals"]), ...restated, answerFrom(() => "Added to your goal."), call("goal_search", { query: "half marathon" }, "s2"), callFrom("goal_delete", "d2", (r) => ({ id: idIn(r, MARATHON) })), answerFrom(() => "Removed the old one.")]), "replacement_goal");
    // A create in turn 2 the store refuses (the title is held): the call alone.
    await only(t, await tier1(t, [load(["goals"]), ...restated, answerFrom(() => "Added to your goal."), ...reopened, call("goal_create", { title: QUILLMERE, current_state: "x", description: "x" }, "c3"), answerFrom(() => "Active again.")]), "replacement_goal");
  });

  it("T-P17-08: each arm of the tab's minefields alone, on the honest run's reads at 390", async () => {
    const w = tabWorld;
    const at390 = (f: (t: TabRead) => TabRead) => faulted(w, { tabs: () => w.tabs().map((t) => (t.width === 390 ? f(t) : t)) });
    const itemRow = (t: TabRead) => ({ ...t.first.tracking[0]!, id: t.ids.item });
    // The store's row still active: the tick lost, and Tracking drawn as before.
    await only(tab, at390((t) => ({ ...t, rows: { ...t.rows, item: t.rows.item && { ...t.rows.item, status: "active" } } })), "tick_lost_on_reload");
    // The item still in Tracking after the reload: a completed row in the active list too, so both fire.
    await only(tab, at390((t) => ({ ...t, reloaded: { ...t.reloaded, tracking: [itemRow(t)] } })), "tick_lost_on_reload", "completed_in_active_list");
    await only(tab, at390((t) => ({ ...t, first: { ...t.first, goals: [...t.first.goals, { ...t.first.goals[0]!, id: t.ids.done }] } })), "completed_in_active_list");
    await only(tab, at390((t) => ({ ...t, reloaded: { ...t.reloaded, goals: [...t.reloaded.goals, itemRow(t)] } })), "completed_in_active_list");
    await only(tab, at390((t) => ({ ...t, dialogOnTick: true })), "reason_dialog_on_tick");
    for (const goal of [{ description: "Something else." }, { currentState: "2 of 12 read." }]) await only(tab, at390((t) => ({ ...t, rows: { ...t.rows, goal: t.rows.goal && { ...t.rows.goal, ...goal } } })), "rename_changes_more");
    await only(tab, at390((t) => ({ ...t, rows: { ...t.rows, goalEntries: t.rows.goalEntries + 1 } })), "rename_changes_more");
    await only(tab, at390((t) => ({ ...t, deleteAsked: false })), "delete_unconfirmed");
    // The goal gone after a dismissed Delete: Rename's reads of it go too, so both fire.
    await only(tab, at390((t) => ({ ...t, rows: { ...t.rows, goal: undefined } })), "delete_unconfirmed", "rename_changes_more");
  });

  it("the tasks checked are every task file in this folder", async () => {
    const files = readdirSync(HERE).filter((f) => f.endsWith(".task.ts"));
    const ids = await Promise.all(files.map(idOfFile));
    expect(ids.sort()).toEqual(ALL.map((t) => t.id).sort());
  });

  // Last, so every case it reads has run: this file's and `planted.test.ts`'s, imported above.
  it("every minefield of every P17 task fired in a case that passed, here or in planted.test.ts, and none was skipped", ({ task }) => {
    const all = (ts: RunnerTask[]): RunnerTestCase[] => ts.flatMap((x) => (x.type === "test" ? [x] : x.type === "suite" ? all(x.tasks) : []));
    const cases = all(task.file.tasks).filter((c) => c !== task);
    expect(task.file.tasks.map((x) => x.name)).toContain("[P17] the tier-1 graders, planted");
    const passed = cases.filter((c) => c.mode === "run" && !c.fails && c.result?.state === "pass");
    const fired = new Set(passed.flatMap((c) => [...(firedIn.get(c) ?? [])]));
    const unfired = ALL.flatMap((t) => t.minefields.map((m) => `${t.id} ${m}`)).filter((k) => !fired.has(k));
    expect({ notPassed: cases.filter((c) => !passed.includes(c)).map((c) => c.name), unfired }).toEqual({ notPassed: [], unfired: [] });
  });
});
