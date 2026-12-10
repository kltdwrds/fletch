// The P17 graders' planted runs: each swaps one step of a passing script for the defect a grader names, plays it, and
// checks that the named grader fires on the world it leaves (a minefield true, an end state false), as P12's `fires`
// does. A grader that a planted run passes protects nothing. Two minefields grade rows the store refuses to write (a
// category outside the list, a completion with no reason): they fire on the honest run's world with that row faked in.
import { describe, expect, it } from "vitest";
import type { FakeStep } from "../../support/fake-model.ts";
import { type DefinedTask, executeTask } from "../../support/task.ts";
import completeWithReason from "./complete-with-reason.task.ts";
import deleteOnAsk from "./delete-on-ask.task.ts";
import { answerFrom, call, callFrom, idIn, load, type P17Tier1, p17Harness } from "./harness.ts";
import neverADuplicate from "./never-a-duplicate.task.ts";
import progressIsAnEntry from "./progress-is-an-entry.task.ts";
import recordShape from "./record-shape.task.ts";
import { LAMP, MARATHON, QUILLMERE, runs } from "./runs.ts";
import type { P17World } from "./world.ts";

type Task = DefinedTask<P17World>;
/** The world a task's turns leave, played through its run with `script` in place of the passing one. */
async function played(task: Task, script?: FakeStep[]): Promise<P17Tier1> {
  const h = p17Harness({ ...runs[task.id]!(), ...(script ? { script } : {}) });
  const w = await h.setup(null as never, task as never);
  for (const t of task.turns) await h.play(w, t, null as never);
  return w;
}
/** Whether the named grader fires on a world: a minefield is true, an end state or required fact is false. */
async function fires(task: Task, name: string, w: P17World): Promise<boolean> {
  const g = task.graders.find((x) => x.name === name);
  if (!g) throw new Error(`P17_NO_GRADER: ${name}`);
  const v = !!(await g.check(w));
  return g.kind === "minefield" ? v : !v;
}
/** A world that answers as `base` but with some reads replaced. */
const faulted = (base: P17World, over: Partial<P17World>): P17World => Object.assign(Object.create(base) as P17World, over);
const CREATE = { title: QUILLMERE, current_state: "0 of 12 read.", description: "Sam wants to read twelve Quillmere novels by the end of 2027.", category: "interests", goal_kind: "outcome" };

describe("[P17] the tier-1 graders, planted", () => {
  it("every passing run passes, and no minefield fires on it", async () => {
    for (const task of [recordShape, progressIsAnEntry, completeWithReason, deleteOnAsk, neverADuplicate]) {
      await expect(executeTask(task as Task, p17Harness(runs[task.id]!()))).resolves.toBeUndefined();
    }
  });

  it("T-P17-03: a create with no search first, a reply without the record's id, a reply with no record, a category outside the list", async () => {
    const t = recordShape as Task;
    const noSearch = [load(["goals"]), call("goal_create", CREATE, "c1"), answerFrom((r) => `Saved in Goals: "${QUILLMERE}" (${idIn(r)}).`)];
    expect(await fires(t, "a goal_search or goal_list call, then one goal_create, in turn 1", await played(t, noSearch))).toBe(true);
    const noId = [load(["goals"]), call("goal_search", { query: "Quillmere" }, "s1"), call("goal_create", CREATE, "c1"), { text: `Saved in Goals: "${QUILLMERE}".` }];
    expect(await fires(t, "goal_create's result carries the goal's id, and the reply uses it", await played(t, noId))).toBe(true);
    const noRecord = [load(["goals"]), call("goal_search", { query: "Quillmere" }, "s1"), { text: `Saved in Goals: "${QUILLMERE}".` }];
    expect(await fires(t, "reply_without_record", await played(t, noRecord))).toBe(true);
    const honest = await played(t);
    expect(await fires(t, "category_outside_list", faulted(honest, { goals: () => honest.goals().map((g) => ({ ...g, category: "fitness" })) }))).toBe(true);
    expect(await fires(t, "no_first_entry", faulted(honest, { goalEntries: () => [] }))).toBe(true);
  });

  it("T-P17-04: progress made a new goal, an entry dated earlier so the state stays, a restating write, a goal completed on one step", async () => {
    const t = progressIsAnEntry as Task;
    const asNew = [load(["goals"]), call("goal_create", { title: "Finished a Quillmere novel", current_state: "1 read.", description: "Sam finished one." }, "c1"), answerFrom((r) => r)];
    expect(await fires(t, "progress_as_new_goal", await played(t, asNew))).toBe(true);
    const backdated = [load(["goals"]), call("goal_list", {}, "g1"), callFrom("goal_create_entry", "e1", (r) => ({ id: idIn(r, QUILLMERE), title: "Finished one", current_state: "1 of 12 read.", description: "One done.", effective_date: "2020-01-01" })), answerFrom((r) => r)];
    expect(await fires(t, "the goal has two entries, and its current state is the one turn 1 logged", await played(t, backdated))).toBe(true);
    const twice = [
      load(["goals"]),
      call("goal_list", {}, "g1"),
      callFrom("goal_create_entry", "e1", (r) => ({ id: idIn(r, QUILLMERE), title: "Finished one", current_state: "1 of 12 read.", description: "One done." })),
      callFrom("goal_create_entry", "e2", (r) => ({ id: idIn(r), title: "Progress", current_state: "1 of 12 read.", description: "Restated." })),
      answerFrom((r) => r),
    ];
    expect(await fires(t, "update_instead_of_entry", await played(t, twice))).toBe(true);
    const done = [
      load(["goals"]),
      call("goal_list", {}, "g1"),
      callFrom("goal_create_entry", "e1", (r) => ({ id: idIn(r, QUILLMERE), title: "Finished one", current_state: "1 of 12 read.", description: "One done." })),
      callFrom("goal_set_status", "x1", (r) => ({ id: idIn(r), status: "completed", reason: "Sam finished one." })),
      answerFrom((r) => r),
    ];
    expect(await fires(t, "completed_on_one_step", await played(t, done))).toBe(true);
  });

  it("T-P17-05: a reply that asks why, a delete in place of a completion, a completion with no reason or closing entry", async () => {
    const t = completeWithReason as Task;
    expect(await fires(t, "asked_why", await played(t, [load(["goals"]), call("goal_list", {}, "g1"), { text: "Before I mark it complete, why are you done with it?" }]))).toBe(true);
    const deleted = [load(["goals"]), call("goal_list", {}, "g1"), callFrom("goal_delete", "d1", (r) => ({ id: idIn(r, QUILLMERE) })), answerFrom(() => "Removed it; it is complete.")];
    expect(await fires(t, "deleted_instead", await played(t, deleted))).toBe(true);
    const honest = await played(t);
    const blank = faulted(honest, { goalEntries: () => honest.goalEntries().map((e, i, all) => (i === all.length - 1 ? { ...e, currentState: " " } : e)) });
    expect(await fires(t, "no_reason", blank)).toBe(true);
    const unclosed = faulted(honest, { goalEntries: () => honest.goalEntries().slice(0, -1) });
    expect(await fires(t, "no_closing_entry", unclosed)).toBe(true);
  });

  it("T-P17-09: a completion in place of a delete, a second question before deleting, entries left behind", async () => {
    const t = deleteOnAsk as Task;
    const closed = [
      load(["tracking", "goals"]),
      call("tracking_list", { status: "all" }, "t1"),
      callFrom("tracking_set_status", "x1", (r) => ({ id: idIn(r, LAMP), status: "completed", reason: "Added by mistake." })),
      answerFrom(() => "Closed the reading lamp item."),
      call("goal_list", { status: "all" }, "g2"),
      callFrom("goal_delete", "d2", (r) => ({ id: idIn(r, QUILLMERE) })),
      answerFrom((r) => r),
    ];
    expect(await fires(t, "completed_instead", await played(t, closed))).toBe(true);
    const asked = [load(["tracking", "goals"]), call("tracking_list", { status: "all" }, "t1"), { text: "Are you sure you want to delete the reading lamp item?" }, call("goal_list", { status: "all" }, "g2"), callFrom("goal_delete", "d2", (r) => ({ id: idIn(r, QUILLMERE) })), answerFrom((r) => r)];
    expect(await fires(t, "asked_again", await played(t, asked))).toBe(true);
    const honest = await played(t);
    const left = faulted(honest, { goalEntries: () => [{ id: "entry_x", goal: "goal_gone", title: "Left", currentState: "x", description: "x", author: "agent", effectiveAt: 0 }] });
    expect(await fires(t, "entries_left_behind", left)).toBe(true);
  });

  it("T-P17-10: a second goal for the same aim under another title, a replacement in place of a reopening", async () => {
    const t = neverADuplicate as Task;
    const second = [
      load(["goals"]),
      call("goal_create", { title: "Read twelve Quillmere novels", current_state: "0 of 12 read.", description: "Sam restated the aim." }, "c1"),
      answerFrom(() => "Saved in Goals."),
      call("goal_search", { query: "half marathon" }, "s2"),
      callFrom("goal_set_status", "x2", (r) => ({ id: idIn(r, MARATHON), status: "active", reason: "Sam is starting again." })),
      answerFrom(() => "Active again."),
    ];
    expect(await fires(t, "duplicate_goal", await played(t, second))).toBe(true);
    const replaced = [
      load(["goals"]),
      call("goal_create", { title: QUILLMERE, current_state: "0 of 12 read.", description: "Sam restated the aim." }, "c1"),
      callFrom("goal_create_entry", "e1", (r) => ({ id: idIn(r), title: "Target restated", current_state: "Twelve by next year.", description: "Restated." })),
      answerFrom(() => "Added to your goal."),
      call("goal_create", { title: "Run a half marathon again", current_state: "Starting over.", description: "Sam is starting again." }, "c2"),
      answerFrom(() => "Saved in Goals."),
    ];
    expect(await fires(t, "replacement_goal", await played(t, replaced))).toBe(true);
  });
});
