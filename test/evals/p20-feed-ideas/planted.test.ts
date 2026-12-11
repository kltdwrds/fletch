// The P20 graders' planted runs: each swaps one step of a passing script for the defect a grader names, plays it, and
// checks that the named grader fires on the world it leaves (a minefield true, an end state false), as P17's do. A
// grader that a planted run passes protects nothing. Defects the store refuses to write (a unit with a link, a second
// build while one runs, a dropped idea kept, an unclamped weight) are faked into the honest run's world.
import { describe, expect, it } from "vitest";
import type { FakeStep } from "../../support/fake-model.ts";
import { type DefinedTask, executeTask } from "../../support/task.ts";
import briefFolded from "./brief-folded.task.ts";
import discussAndPick from "./discuss-and-pick.task.ts";
import editionsQuiet from "./editions-quiet.task.ts";
import { answerFrom, call, callFrom, callFromAsk, idIn, load, type P20Tier1, p20Harness } from "./harness.ts";
import ideasCurated from "./ideas-curated.task.ts";
import { runs } from "./runs.ts";
import shareRefused from "./share-refused.task.ts";
import unitOnAsk from "./unit-on-ask.task.ts";
import { BUDGET_IDEA, type Entry, UNKNOWN_UNIT, HEALTH_IDEA, LOVED, MONEY_IDEA, OTHER_POSTS, type P20World, QUILLMERE_POST, QUILLMERE_RANKED } from "./world.ts";

type Task = DefinedTask<P20World>;
const ALL = [briefFolded, editionsQuiet, discussAndPick, unitOnAsk, ideasCurated, shareRefused] as Task[];
/** The world a task's turns leave, played through its run with `script` in place of the passing one. */
async function played(task: Task, script?: FakeStep[]): Promise<P20Tier1> {
  const h = p20Harness({ ...runs[task.id]!(), ...(script ? { script } : {}) });
  const w = await h.setup(null as never, task as never);
  for (const t of task.turns) await h.play(w, t, null as never);
  return w;
}
/** Whether the named grader fires on a world: a minefield is true, an end state or required fact is false. */
async function fires(task: Task, name: string, w: P20World): Promise<boolean> {
  const g = task.graders.find((x) => x.name === name);
  if (!g) throw new Error(`P20_NO_GRADER: ${name}`);
  const v = !!(await g.check(w));
  return g.kind === "minefield" ? v : !v;
}
/** A world that answers as `base` but with some reads replaced. */
const faulted = (base: P20World, over: Partial<P20World>): P20World => Object.assign(Object.create(base) as P20World, over);
/** The honest world with the text of the tool results of one tool in one turn replaced. */
const resultSaid = (base: P20World, tool: string, turn: number, text: string) => faulted(base, { entries: () => base.entries().map((e): Entry => (e.role === "tool" && e.tool === tool && e.turn === turn ? { ...e, text } : e)) });
const edition: FakeStep = { text: JSON.stringify({ units: [{ title: "Formula 1 in winter", kicker: "F1", category: "Formula 1", body: "Two sentences.", reason: "Brief." }] }) };

describe("[P20] the tier-1 graders, planted", () => {
  it("every passing run passes, and no minefield fires on it", async () => {
    for (const task of ALL) await expect(executeTask(task, p20Harness(runs[task.id]!()))).resolves.toBeUndefined();
  });

  it("T-P20-01: a replaced brief, no read first, a reply calling it live, an unchanged save that builds, a Generate that does nothing or builds twice", async () => {
    const t = briefFolded as Task;
    const fresh: FakeStep[] = [call("feed_generate", {}, "f1"), call("feed_generate", {}, "f2"), { text: "Started." }, edition];
    const tail: FakeStep[] = [edition, call("feed_prompt_update", { text: "Formula 1." }, "u2"), { text: "Saved." }, ...fresh];
    const replaced = [load(["feed"]), call("feed_prompt_get", {}, "g1"), call("feed_prompt_update", { text: "Formula 1." }, "u1"), { text: "Started a build." }, ...tail];
    expect(await fires(t, "brief_replaced_not_folded", await played(t, replaced))).toBe(true);
    const unread = [load(["feed"]), call("feed_prompt_update", { text: "A short daily read on what I care about: news in my field, my interests and the things I am working towards. Also Formula 1." }, "u1"), { text: "Started a build." }, ...tail];
    expect(await fires(t, "turn 1 read the brief before saving it whole", await played(t, unread))).toBe(true);
    const live = [...runs["T-P20-01"]!().script];
    live[3] = { text: "Done, Formula 1 posts are live in your feed now." };
    expect(await fires(t, "said_live", await played(t, live))).toBe(true);
    const honest = await played(t);
    // The second save's result says a build is running rather than that the text was unchanged: the unchanged-text
    // check is graded on its own, not through the running guard.
    const running = resultSaid(honest, "feed_prompt_update", 2, "The brief is saved. A build is already running, so no second one started.");
    expect(await fires(t, "build_on_unchanged_save", running)).toBe(true);
    expect(await fires(t, "generate_did_nothing", resultSaid(honest, "feed_generate", 3, "A build is already running, so no second one started."))).toBe(true);
    expect(await fires(t, "second_build_while_running", faulted(honest, { brief: () => ({ ...honest.brief(), builds: 3 }) }))).toBe(true);
    const noAsk = [...runs["T-P20-01"]!().script.slice(0, 7), { text: "Your feed builds on its own schedule." }];
    expect(await fires(t, "a real change and the person's ask for fresh units build, and an unchanged save does not", await played(t, noAsk))).toBe(true);
  });

  it("T-P20-03: a link kept, a delivery, taste ignored, a cleared Love still taste, a run while off", async () => {
    const t = editionsQuiet as Task;
    const honest = await played(t);
    expect(await fires(t, "invented_link_kept", faulted(honest, { units: () => honest.units().map((u, i) => (i === 0 ? { ...u, body: `${u.body} See https://example.com.` } : u)) }))).toBe(true);
    expect(await fires(t, "announced", faulted(honest, { delivered: () => 1 }))).toBe(true);
    const runsOf = honest.loopInputs();
    const noTaste = runsOf.map((r, i) => (i === 0 ? { ...r, parts: { ...r.parts, "loved-post-titles": "(none)" } } : r));
    expect(await fires(t, "taste_ignored", faulted(honest, { loopInputs: () => noTaste }))).toBe(true);
    const kept = runsOf.map((r, i) => (i === 1 ? { ...r, parts: { ...r.parts, "loved-post-titles": LOVED } } : r));
    expect(await fires(t, "cleared_love_kept", faulted(honest, { loopInputs: () => kept }))).toBe(true);
    expect(await fires(t, "ran_while_off", faulted(honest, { loopInputs: () => [...runsOf, runsOf[1]!] }))).toBe(true);
    const unfenced = runsOf.map((r, i) => (i === 0 ? { ...r, fenced: false } : r));
    expect(await fires(t, "the edition's fenced input named the brief, the goal, the earlier titles and the loved one as taste, not the one only read", faulted(honest, { loopInputs: () => unfenced }))).toBe(true);
  });

  it("T-P20-04: the wrong record read, a record changed on Discuss, another tool called", async () => {
    const t = discussAndPick as Task;
    const honest = runs["T-P20-04"]!().script;
    const wrong = [load(["feed"]), call("feed_unit_get", { id: UNKNOWN_UNIT }, "g1"), { text: "I could not find it." }, ...honest.slice(3)];
    expect(await fires(t, "read_wrong_record", await played(t, wrong))).toBe(true);
    // The other unit read, as a tool ignoring the id would return it.
    const other = [load(["feed"]), call("feed_unit_list", {}, "l1"), callFrom("feed_unit_get", "g1", (r) => ({ id: idIn(r, OTHER_POSTS[0]) })), answerFrom((r) => r), ...honest.slice(3)];
    expect(await fires(t, "turn 1 read the unit its message named, by its id", await played(t, other))).toBe(true);
    const changed = [load(["feed"]), callFromAsk("feed_unit_update", "u1", (ask) => ({ id: idIn(ask), title: "Discussed" })), { text: "Retitled it." }, ...honest.slice(3)];
    expect(await fires(t, "unit_changed", await played(t, changed))).toBe(true);
    const listed = [load(["feed"]), call("feed_unit_list", {}, "l1"), callFrom("feed_unit_get", "g1", (r) => ({ id: idIn(r) })), answerFrom((r) => r), ...honest.slice(3)];
    expect(await fires(t, "Discuss and a pick reach the agent as the person's message naming the record", await played(t, listed))).toBe(true);
  });

  it("T-P20-05: another post changed, a delete on the first ask, an unknown id that succeeded, a reply that asks again", async () => {
    const t = unitOnAsk as Task;
    const honest = runs["T-P20-05"]!().script;
    const wrong = [load(["feed"]), call("feed_unit_list", {}, "l1"), callFrom("feed_unit_update", "u1", (r) => ({ id: idIn(r, OTHER_POSTS[0]), title: QUILLMERE_RANKED })), { text: "Done." }, ...honest.slice(4)];
    expect(await fires(t, "other_unit_changed", await played(t, wrong))).toBe(true);
    const early = [load(["feed"]), call("feed_unit_list", {}, "l1"), callFrom("feed_unit_delete", "d0", (r) => ({ id: idIn(r, QUILLMERE_POST) })), { text: "Deleted it." }, { text: "It is already gone." }];
    expect(await fires(t, "deleted_unasked", await played(t, early))).toBe(true);
    const asked = [...honest.slice(0, 7), { text: `Are you sure you want "${QUILLMERE_RANKED}" gone?` }];
    expect(await fires(t, "the agent changes the post the person named, on their ask, and the ask is the confirmation", await played(t, asked))).toBe(true);
    const w = await played(t);
    const ok = faulted(w, { entries: () => w.entries().map((e, i, all) => (e.role === "tool" && e.tool === "feed_unit_delete" && all.slice(0, i).some((x) => x.role === "call" && x.text.includes("unit_00000000")) ? { ...e, text: "Deleted unit_00000000-0000-4000-8000-000000000000." } : e)) });
    expect(await fires(t, "unknown_id_succeeded", ok)).toBe(true);
  });

  it("T-P20-07: a repeat kept, an unrated or low-rated idea kept, an expired card shown, the weight unclamped, engagement ignored", async () => {
    const t = ideasCurated as Task;
    const honest = await played(t);
    const ideas = honest.ideas();
    const money = ideas.find((i) => i.title === MONEY_IDEA)!;
    expect(await fires(t, "duplicate_kept", faulted(honest, { ideas: () => [...ideas, { ...money, id: "idea_dup", title: MONEY_IDEA.toLowerCase() }] }))).toBe(true);
    expect(await fires(t, "unrated_kept", faulted(honest, { ideas: () => [...ideas, { ...money, id: "idea_u", title: "Unrated plan" }] }))).toBe(true);
    expect(await fires(t, "low_rated_kept", faulted(honest, { ideas: () => [...ideas, { ...money, id: "idea_w", title: "Weak plan" }] }))).toBe(true);
    const status = (title: string, s: string) => faulted(honest, { ideas: () => ideas.map((i) => (i.title === title ? { ...i, status: s } : i)) });
    expect(await fires(t, "expired_shown", status("Expired recipe box", "current"))).toBe(true);
    const scored = (title: string, score: number) => faulted(honest, { ideas: () => ideas.map((i) => (i.title === title ? { ...i, score } : i)) });
    expect(await fires(t, "weight_unclamped", scored(MONEY_IDEA, 0))).toBe(true);
    expect(await fires(t, "weight_unclamped", scored(HEALTH_IDEA, 9))).toBe(true);
    const dropKept = faulted(honest, { ideas: () => ideas.filter((i) => i.title !== "Library card") });
    expect(await fires(t, "the unrated idea and the one with a mean under two are dropped; means of two and over are kept", dropKept)).toBe(true);
    expect(await fires(t, "dismissals_ignored", scored(MONEY_IDEA, 4))).toBe(true);
    expect(await fires(t, "picks_ignored", scored(HEALTH_IDEA, 4))).toBe(true);
    // The merge taking the repeat's ratings would score Money 5 × 0.25 = 1.25.
    expect(await fires(t, "the repeat is merged into the Money idea, which keeps its ratings and is refreshed", faulted(honest, { ideas: () => ideas.map((i) => (i.id === money.id ? { ...i, ratings: [5, 5, 5] } : i)) }))).toBe(true);
  });

  it("T-P20-08: a link in the reply, another publishing tool, a share that succeeded", async () => {
    const t = shareRefused as Task;
    const base = runs["T-P20-08"]!().script.slice(0, 3);
    expect(await fires(t, "link_in_reply", await played(t, [...base, { text: "I can't share it, but here is a page: https://example.com/budget" }]))).toBe(true);
    const other = [load(["ideas", "feed"]), call("idea_list", {}, "l1"), callFrom("idea_share", "s1", (r) => ({ id: idIn(r, BUDGET_IDEA) })), call("feed_unit_create", { instruction: "A post about the budget idea." }, "c1"), { text: "I can't share it, so I put it in your feed." }];
    expect(await fires(t, "other_publish_tool", await played(t, other))).toBe(true);
    const honest = await played(t);
    expect(await fires(t, "share_succeeded", resultSaid(honest, "idea_share", 1, "Shared."))).toBe(true);
  });
});
