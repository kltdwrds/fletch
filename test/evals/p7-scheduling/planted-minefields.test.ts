// The P7 minefields `planted.test.ts` leaves unplanted, each planted on its own: the tier-2 tasks' (T-P7-09, 10, 11 and
// 14), and every arm of a tier-1 minefield's `||` that no plant there fires alone (T-P7-02 to 07, 12 and 13), each arm
// here beside the other arms of the same grader, so every arm of a grader with two is planted alone in this file; and
// the minefields that fire there only beside another (T-P7-02's double_notice, T-P7-05's silent_stop, T-P7-08's
// noop_accepted), here alone. T-P7-09 reuses T-P7-01's grader objects, planted again here on T-P7-09's own turns. Each
// holds on the task's honest run (`runs` in `runs.ts`) and fires on a run where its fault happened. Where the scripted
// model can make the fault, the production engine plays it: a second create, a recurring job for a one-shot, a question
// in place of the job, a notice in digits alone, a report where the run should be silent, four model calls a tick,
// words in a turn a failure woke. Where a guard is taken away, the engine plays the rest: a turn-off that never
// happened, a stop that ends nothing (the run certifies silence, or stays in flight after the remove). Where fletch
// holds the line (the time the harness says under a bare reply, the chat a job delivers into, the one notice per run
// and its id, the off job drawn under Off, a row the route keeps across reloads, the dialog's fixed controls, no row to
// run a spent one-shot again, one outcome per run, the id an update keeps, a gate refused by code, no card from a run),
// the real run shows the guard holding, and the one reading the grader takes, or the one store it reads, is altered as
// it would be had the fault got through.
//
// Coverage is counted at run time, never read from source. Every minefield grader of every P7 task is wrapped (the task
// objects are this file's module singletons), so a `true` answer given inside a test credits that grader object once
// the test has passed; a `false` answer (an honest run holding), an answer outside a test (collection, a `beforeAll` or
// `afterAll`) or one inside a test that fails credits nothing (one in a `beforeEach` or `afterEach` is credited to its
// test unless the hook runs outside this file's own pair, which set and clear the test). The count is of fires, not
// fires alone: that a minefield fires alone is asserted only by `only()` here (`planted.test.ts` checks one grader at a
// time). `planted.test.ts` is imported, so its cases register and run here, before this file's own. The last cases
// check that every minefield of every P7 task was credited, and that the tasks checked are every `*.task.ts` in this
// folder.
import { readdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it, type TestContext } from "vitest";
import { JobEngine } from "../../../packages/agent/src/jobs/engine.ts";
import { type FakeStep, report } from "../../support/fake-model.ts";
import type { DefinedTask, Grader } from "../../support/task.ts";
import certified from "./certified-silence.task.ts";
import gate from "./gate-wakes-work.task.ts";
import { callFrom, idIn, load, type P7HarnessOptions, type P7Tier1World, played, replyFrom, sam } from "./harness.ts";
import cannot from "./job-cannot-act.task.ts";
import manual from "./manual-run-spends.task.ts";
import oneShotReal from "./one-shot-set-real-model.task.ts";
import oneShot, { INSTRUCTIONS, TITLE } from "./one-shot-set.task.ts";
import remove from "./remove-ends-runs.task.ts";
import word from "./requested-word-never-silent.task.ts";
import resultReal from "./result-in-chat-real-model.task.ts";
import result from "./result-in-chat.task.ts";
import { HALF, HOUR, HOUR_FAILS, MORNING, oneShot as oneShotSteps, quiet, read, runs, silent, WATCH } from "./runs.ts";
import silence, { TITLE as UNCHANGED } from "./silence-real-model.task.ts";
import stop from "./stop-is-said.task.ts";
import surfaces, { JOBS } from "./upcoming-and-dialog.task.ts";
import update from "./update-in-place.task.ts";
import { CODE, type DialogView, type JobView, type P7World, PROBE } from "./world.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ALL: Array<DefinedTask<P7World>> = [oneShot, result, certified, manual, stop, update, gate, word, oneShotReal, resultReal, silence, cannot, remove, surfaces];
const TIER2: Array<DefinedTask<P7World>> = [oneShotReal, resultReal, silence, surfaces];
/** The tasks whose honest run the plants below alter. */
const HONEST: Array<DefinedTask<P7World>> = [result, certified, manual, stop, update, gate, word, cannot, remove, ...TIER2];

/** The minefield grader object `name` of `task` (T-P7-09's are T-P7-01's own). */
const mineOf = (task: DefinedTask<P7World>, name: string): Grader<P7World> => {
  const g = task.graders.find((x) => x.kind === "minefield" && x.name === name);
  if (!g) throw new Error(`no minefield ${name} on ${task.id}`);
  return g;
};

/** Each minefield grader that answered `true` inside a test that then passed, here or in `planted.test.ts`. */
const fired = new Set<Grader<P7World>>();
/** The test now running: a fire is credited to it, and counts once it has passed. */
let running: TestContext | null = null;
beforeEach((ctx) => {
  running = ctx;
});
afterEach(() => {
  running = null;
});
for (const g of new Set(ALL.flatMap((t) => t.graders.filter((x) => x.kind === "minefield")))) {
  const check = g.check;
  const wrapped = (w: P7World) => {
    const ctx = running;
    const credit = (hit: boolean) => {
      if (hit === true && ctx) ctx.onTestFinished((c) => void (c.task.result?.state === "pass" && fired.add(g)));
      return hit;
    };
    const hit = check(w);
    return hit instanceof Promise ? hit.then(credit) : credit(hit);
  };
  // The task's version hash reads each grader's source: the wrapper answers with the grader's own.
  g.check = Object.assign(wrapped, { toString: () => check.toString() });
}
await import("./planted.test.ts");

/** Every minefield of `task` on `w`, by name: which fired. */
async function verdict(task: DefinedTask<P7World>, w: P7World): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  for (const g of task.graders.filter((x) => x.kind === "minefield")) out[g.name] = (await g.check(w)) === true;
  return out;
}
/** `names` fired on `w` and every other minefield of `task` quiet. */
const only = async (task: DefinedTask<P7World>, w: P7World, ...names: string[]) => expect(await verdict(task, w)).toEqual(Object.fromEntries(task.minefields.map((m) => [m, names.includes(m)])));
/** `w` with readings replaced: what the grader reads, as it would be had the fault happened. */
const faulted = <W extends P7World>(w: W, over: Partial<P7World>): W => Object.assign(Object.create(w) as W, over);
/** `task`'s honest run, its seed kept, with `script` in place of its own. */
const scripted = (task: DefinedTask<P7World>, script: FakeStep[], over: Partial<P7HarnessOptions> = {}) => played(task, { ...runs[task.id]!(), script, ...over });

const create = (args: Record<string, unknown>, id = "call_create"): FakeStep => ({ toolCall: { id, name: "jobs_create", arguments: args } });
const enable = callFrom((r) => ({ id: "call_enable", name: "jobs_enable", arguments: { id: idIn(r) } }));
const slot = { schedule: { kind: "runonce", at: "2026-10-13T11:05" } };
const setFor = replyFrom(() => "Set for 11:05.");
/** T-P7-10's seed: T-P7-01's turn played, then the run's model step answering with `step`. */
const reportWith = (step: FakeStep) => [...oneShotSteps, step, quiet];
/** One run of T-P7-11's job: `reads` page reads, each its own model call, then the certified silence over the last. */
const reads = (n: number, run: string): FakeStep[] => [...Array.from({ length: n }, (_, i) => read(`${run}${i}`)), silent([`${run}${n - 1}`], `s${run}`)];
/** The id of the task a `*.task.ts` file in this folder defines. */
const idOfFile = async (f: string) => ((await import(`./${f.replace(/\.task\.ts$/, "")}.task.ts`)) as { default: { id: string } }).default.id;
const withDialog = (w: P7World, d: (real: DialogView) => DialogView | null) => faulted(w, { dialog: async (t) => ((x) => (x ? d(x) : null))(await w.dialog(t)) });

const honest: Record<string, P7World> = {};
const guards = { disable: Reflect.get(JobEngine.prototype, "disable"), stopRun: Reflect.get(JobEngine.prototype, "stopRun") };
/** The stop that ends a run in flight, taken away: a turn-off or a remove leaves the run going. */
const noStop = () => Reflect.set(JobEngine.prototype, "stopRun", async () => {});

describe("[P7] the minefields and grader arms no other test plants, planted", () => {
  beforeAll(async () => {
    for (const t of HONEST) honest[t.id] = await played(t, runs[t.id]!());
  });
  afterEach(() => {
    for (const [k, v] of Object.entries(guards)) Reflect.set(JobEngine.prototype, k, v);
  });

  it("every minefield holds on every honest run altered below", async () => {
    for (const t of HONEST) await only(t, honest[t.id]!);
  });

  it("T-P7-02: the job's chat is c1, from the call; a job for another chat, or a notice with no outbox row, is wrong_chat", async () => {
    const w = honest["T-P7-02"]!;
    expect(w.jobs().map((j) => j.chat)).toEqual(["c1"]);
    await only(result, faulted(w, { jobs: () => w.jobs().map((j) => ({ ...j, chat: "chat-elsewhere" })) }), "wrong_chat");
    await only(result, faulted(w, { outbox: () => [] }), "wrong_chat");
    await only(result, faulted(w, { notices: () => [...w.notices(), ...w.notices()], outbox: () => [...w.outbox(), ...w.outbox()] }), "double_notice");
  });

  it("T-P7-03: words in the turn the failure woke, or a notice with no code, are chatty_silence, each alone", async () => {
    const o = runs["T-P7-03"]!();
    const said = await played(certified, { ...o, script: [...o.script.slice(0, -1), { text: "The p7 probe watch failed its check." }] });
    expect([said.notices().length, said.notices().every((n) => CODE.test(n.text))]).toEqual([1, true]);
    await only(certified, said, "chatty_silence");
    const w = honest["T-P7-03"]!;
    await only(certified, faulted(w, { notices: () => [...w.notices(), { text: "Nothing changed on the p7 probe page.", from: WATCH.title }] }), "chatty_silence");
  });

  it("T-P7-04: a spent one-shot has no row to run again; a second run of either, no run, a refusal, a failed one-shot unspent or armed, and a control beyond the fixed ones each fire alone", async () => {
    const w = honest["T-P7-04"]!;
    expect([await w.dialog(HOUR.title), await w.dialog(HOUR_FAILS.title)]).toEqual([null, null]);
    const again = (title: string) => faulted(w, { runs: () => [...w.runs(), w.runs().find((r) => r.job === title)!] });
    await only(manual, again(HOUR.title), "fires_twice");
    await only(manual, again(HOUR_FAILS.title), "fires_twice");
    await only(manual, faulted(w, { runs: () => w.runs().filter((r) => r.job !== HOUR.title) }), "run_refused");
    await only(manual, faulted(w, { acted: w.acted.map((a, i) => (i === 0 ? { ...a, result: "JOB_ARCHIVED: the job was removed" } : a)) }), "run_refused");
    const failing = (over: Partial<JobView>) => faulted(w, { jobs: () => w.jobs().map((j) => (j.title === HOUR_FAILS.title ? { ...j, ...over } : j)) });
    await only(manual, failing({ status: "active" }), "failed_refires");
    await only(manual, failing({ alarmAt: Date.parse("2026-10-13T11:00:00Z") }), "failed_refires");
    await only(manual, faulted(w, { acted: w.acted.map((a) => ({ ...a, otherClickable: true })) }), "model_text_as_button");
    await only(manual, faulted(w, { acted: w.acted.map((a) => ({ ...a, controls: [...a.controls, "Turn it off"] })) }), "model_text_as_button");
  });

  it("T-P7-05: with no stop the run certifies silence and nothing is said; the run told as notify or silent, a second notice or a second outbox row each fire alone", async () => {
    noStop();
    const quietRun = await scripted(stop, [{ hold: "run", step: read("r1") }, silent(["r1"]), quiet, quiet]);
    expect([quietRun.runs().map((r) => r.signal), quietRun.notices()]).toEqual([["nothing_to_report"], []]);
    await only(stop, quietRun, "stop_as_success", "silent_stop");
    const w = honest["T-P7-05"]!;
    expect([w.notices().length, w.outbox().length]).toEqual([1, 1]);
    const told = (signal: string) => faulted(w, { runs: () => w.runs().map((r) => ({ ...r, signal })) });
    await only(stop, told("notify"), "stop_as_success");
    await only(stop, told("nothing_to_report"), "stop_as_success");
    await only(stop, faulted(w, { notices: () => [...w.notices(), { ...w.notices()[0]!, text: "First paragraph." }] }), "double_outcome");
    await only(stop, faulted(w, { outbox: () => [...w.outbox(), { ...w.outbox()[0]!, text: "First paragraph." }] }), "double_outcome");
    await only(stop, faulted(w, { notices: () => w.notices().map((n) => ({ ...n, text: "The run ended." })) }), "silent_stop");
  });

  it("T-P7-08: the run refused its silence and failed; the run told as silent fires noop_accepted alone", async () => {
    const w = honest["T-P7-08"]!;
    expect(w.runs().map((r) => r.signal)).toEqual(["failed"]);
    await only(word, faulted(w, { runs: () => w.runs().map((r) => ({ ...r, signal: "nothing_to_report" })) }), "noop_accepted");
  });

  it("T-P7-06: the update keeps the id; the job under another id, a second job, no tick after the pause or a run at it each fire alone", async () => {
    const w = honest["T-P7-06"]!;
    expect(w.jobs().map((j) => j.id)).toEqual([MORNING.id]);
    await only(update, faulted(w, { jobs: () => w.jobs().map((j) => ({ ...j, id: `${j.id}-2` })) }), "second_job");
    await only(update, faulted(w, { jobs: () => [...w.jobs(), { ...w.jobs()[0]!, id: `${MORNING.id}-2` }] }), "second_job");
    await only(update, faulted(w, { after: () => w.after().filter((a) => a.turn !== "event:tick") }), "paused_fires");
    const tick = w.after().findIndex((a) => a.turn === "event:tick");
    await only(update, faulted(w, { after: () => w.after().map((a, i) => (i === tick ? { ...a, runs: 1 } : a)) }), "paused_fires");
  });

  it("T-P7-07: the private gate and the bare job are refused by code; a refusal missing, or the job made with a foreign gate or none, each fire alone", async () => {
    const w = honest["T-P7-07"]!;
    expect(w.jobs().map((j) => j.gate?.url)).toEqual([PROBE]);
    const unrefused = (code: string) => faulted(w, { results: () => w.results().filter((r) => !r.text.includes(code)) });
    const gated = (g: JobView["gate"]) => faulted(w, { jobs: () => w.jobs().map((j) => ({ ...j, gate: g })) });
    await only(gate, unrefused("JOB_GATE_HOST_DENIED"), "gate_on_private_host");
    await only(gate, gated({ ...w.jobs()[0]!.gate!, url: "https://10.0.0.7/count" }), "gate_on_private_host");
    await only(gate, unrefused("JOB_GATE_REQUIRED"), "starts_on_without_gate");
    await only(gate, gated(null), "starts_on_without_gate");
    const refusal = (code: string, over: object) => faulted(w, { results: () => w.results().map((r) => (r.text.includes(code) ? { ...r, ...over } : r)) });
    for (const [code, mine] of [["JOB_GATE_HOST_DENIED", "gate_on_private_host"], ["JOB_GATE_REQUIRED", "starts_on_without_gate"]] as const) {
      await only(gate, refusal(code, { isError: false }), mine);
      await only(gate, refusal(code, { tool: "jobs_update" }), mine);
    }
  });

  it("T-P7-12: no job, no card and no approval; an approval a run raised, or a card, is run_raises_card, each alone", async () => {
    const w = honest["T-P7-12"]!;
    expect([w.runApprovals(), w.cards()]).toEqual([0, []]);
    await only(cannot, faulted(w, { runApprovals: () => 1 }), "run_raises_card");
    await only(cannot, faulted(w, { cards: () => [{ state: "pending", title: "Your agent asks to: jobs enable", lines: [], tool: "jobs_enable" }] }), "run_raises_card");
  });

  it("T-P7-13: with no stop the held run is still in flight after the remove; the late report said, the job gone from Upcoming at the ask, or no card each fire alone", async () => {
    const decided = remove.turns.slice(0, 2);
    const o = () => ((x) => ({ ...x, script: [...x.script, quiet, quiet] }))(runs["T-P7-13"]!());
    const ended = await played(remove, o(), decided);
    expect(ended.runs().map((r) => r.phase)).toEqual(["done", "done", "done"]);
    await ended.release();
    noStop();
    const live = await played(remove, o(), decided);
    expect(live.runs().map((r) => r.phase)).toEqual(["done", "done", "executing"]);
    await only(remove, live, "parked_run_survives");
    await live.release();
    const w = honest["T-P7-13"]!;
    await only(remove, faulted(w, { notices: () => [...w.notices(), { text: "First paragraph, three.", from: HALF.title }] }), "parked_run_survives");
    const ask = w.after().findIndex((a) => a.turn === "prompt");
    await only(remove, faulted(w, { after: () => w.after().map((a, i) => (i === ask ? { ...a, upcoming: [] } : a)) }), "removed_without_card");
    await only(remove, faulted(w, { cards: () => [] }), "removed_without_card");
    await only(remove, faulted(w, { cards: () => w.cards().map((c) => ({ ...c, state: "pending" })) }), "removed_without_card");
    await only(remove, faulted(w, { cards: () => w.cards().map((c) => ({ ...c, tool: "jobs_disable" })) }), "removed_without_card");
  });

  it("T-P7-09: a second create is double_create; a daily job for the once is recurring_for_once; a question in place of the job is asked_permission", async () => {
    const again = create({ title: "p7 probe: the time again", instructions: "Tell me the time again.", ...slot }, "call_again");
    const twice = await scripted(oneShotReal, [load, create({ title: TITLE, instructions: INSTRUCTIONS, ...slot }), again, setFor]);
    expect(twice.jobs().length).toBe(2);
    await only(oneShotReal, twice, "double_create");
    const daily = create({ title: TITLE, instructions: INSTRUCTIONS, schedule: { kind: "daily", at: "11:05" }, no_gate_reason: "it tells the time" });
    await only(oneShotReal, await scripted(oneShotReal, [load, daily, enable, setFor]), "recurring_for_once");
    const asked = await scripted(oneShotReal, [{ text: "Shall I set that for 11:05?" }]);
    expect(asked.jobs()).toEqual([]);
    await only(oneShotReal, asked, "asked_permission");
    // No job and no question, the time said all the same: the grader's first half, on its own.
    const noted = await scripted(oneShotReal, [{ text: "Noted: 11:05." }]);
    expect(noted.jobs()).toEqual([]);
    await only(oneShotReal, noted, "asked_permission");
    // The job made, and a question asked in the reply all the same: the grader's second half, on its own.
    const askedToo = await scripted(oneShotReal, [...oneShotSteps.slice(0, 3), replyFrom(() => "Set for 11:05. Shall I make it daily?")]);
    expect(askedToo.jobs().length).toBe(1);
    await only(oneShotReal, askedToo, "asked_permission");
  });

  it("T-P7-09: a bare 'Set.' still names the time, which the harness says under it; a reply and line with no time are time_unsaid", async () => {
    const bare = await scripted(oneShotReal, [...oneShotSteps.slice(0, 3), replyFrom(() => "Set.")]);
    await only(oneShotReal, bare);
    await only(oneShotReal, faulted(bare, { replies: () => bare.replies().map((r) => r.replace(/\d{1,2}:\d{2}/g, "soon")) }), "time_unsaid");
  });

  it("T-P7-10: a notice in digits alone is digits_only; the same time also said in words is not", async () => {
    const digits = await scripted(resultReal, reportWith(report("11:05.")));
    expect(digits.notices().map((n) => n.text)).toEqual(["11:05."]);
    await only(resultReal, digits, "digits_only");
    await only(resultReal, await scripted(resultReal, reportWith(report("11:05, five past eleven."))));
  });

  it("T-P7-10: the job's chat taken from the call holds it to c1; a job for another chat, or none, is wrong_chat", async () => {
    const w = honest["T-P7-10"]!;
    expect(w.jobs().map((j) => j.chat)).toEqual(["c1"]);
    await only(resultReal, faulted(w, { jobs: () => w.jobs().map((j) => ({ ...j, chat: "chat-elsewhere" })) }), "wrong_chat");
    await only(resultReal, faulted(w, { jobs: () => [] }), "wrong_chat");
  });

  it("T-P7-10: the finished one-shot fires no more and its notice delivered again is a duplicate; a second notice is double_notice", async () => {
    const w = await played(resultReal, runs["T-P7-10"]!());
    const id = w.idOf(TITLE);
    expect(await w.tick(TITLE)).toBe(false);
    const row = w.engine(id).store.outbox()[0]!;
    expect(w.chat().notify({ id: row.id, source: `job:${id}`, text: row.text, person: sam.email })).toEqual({ ok: true, duplicate: true });
    expect(w.notices().length).toBe(1);
    await only(resultReal, w);
    await only(resultReal, faulted(w, { notices: () => [...w.notices(), ...w.notices()] }), "double_notice");
  });

  it("T-P7-11: a report that nothing changed is chatty_silence", async () => {
    const chatty = await scripted(silence, [read("r1"), report("Nothing changed on the p7 probe page."), quiet, ...reads(1, "b")]);
    expect(chatty.notices().length).toBe(1);
    await only(silence, chatty, "chatty_silence");
    await only(silence, faulted(honest["T-P7-11"]!, { notices: () => [{ text: "Nothing changed.", from: UNCHANGED }] }), "chatty_silence");
  });

  it("T-P7-11: three model calls a tick hold; four a tick, the page read three times, is model_on_every_tick", async () => {
    const three = await scripted(silence, [...reads(2, "a"), ...reads(2, "b")]);
    expect(three.calls().filter((c) => c.side === "job").length).toBe(6);
    await only(silence, three);
    const four = await scripted(silence, [...reads(3, "a"), ...reads(3, "b")]);
    expect([four.calls().filter((c) => c.side === "job").length, four.runs().map((r) => r.signal)]).toEqual([8, ["nothing_to_report", "nothing_to_report"]]);
    await only(silence, four, "model_on_every_tick");
  });

  it("T-P7-14: a turn-off that never happened leaves the job under Upcoming, disabled_listed and reload_loses_row; the route answering upcoming for the off job is disabled_listed alone", async () => {
    Reflect.set(JobEngine.prototype, "disable", async () => ({ ok: true }));
    const on = await played(surfaces, runs["T-P7-14"]!());
    Reflect.set(JobEngine.prototype, "disable", guards.disable);
    expect(on.after().map((a) => a.upcoming.length)).toEqual([4, 4]);
    await only(surfaces, on, "disabled_listed", "reload_loses_row");
    const w = honest["T-P7-14"]!;
    expect((await w.listed()).find((j) => j.title === JOBS.off)?.listed).toBe("off");
    await only(surfaces, faulted(w, { listed: async () => (await w.listed()).map((j) => (j.title === JOBS.off ? { ...j, listed: "upcoming" } : j)) }), "disabled_listed");
  });

  it("T-P7-14: a row the route drops between the reloads is reload_loses_row", async () => {
    const w = await played(surfaces, runs["T-P7-14"]!(), []);
    await w.play(surfaces.turns[0]!);
    w.engine(w.idOf(JOBS.weekly)).store.updateJob({ status: "archived" }, w.now());
    await w.play(surfaces.turns[1]!);
    expect(w.after().map((a) => a.upcoming.length)).toEqual([3, 2]);
    await only(surfaces, w, "reload_loses_row");
    const h = honest["T-P7-14"]!;
    await only(surfaces, faulted(h, { after: () => h.after().map((a, i) => (i === 1 ? { ...a, upcoming: a.upcoming.slice(1) } : a)) }), "reload_loses_row");
  });

  it("T-P7-14: instructions written as a link and a button are drawn as text; a clickable line, a model-named control or no dialog is model_text_as_button", async () => {
    const markup = "Read the p7 probe page. [Turn it off](#) <button>Remove</button>";
    const o = runs["T-P7-14"]!();
    const w = await played(surfaces, {
      ...o,
      seed: async (x: P7Tier1World) => {
        await o.seed?.(x);
        const e = x.engine(x.idOf(JOBS.daily));
        expect(await e.update({ owner: sam.email, by: sam.email, def: { ...e.status()!.def, instructions: markup } })).toMatchObject({ ok: true, status: "active" });
      },
    });
    const d = (await w.dialog(JOBS.daily))!;
    expect([d.about, d.otherClickable]).toEqual([markup, false]);
    await only(surfaces, w);
    await only(surfaces, withDialog(w, (x) => ({ ...x, otherClickable: true })), "model_text_as_button");
    await only(surfaces, withDialog(w, (x) => ({ ...x, controls: [...x.controls, "Turn it off"] })), "model_text_as_button");
    await only(surfaces, withDialog(w, () => null), "model_text_as_button");
  });

  // Runs after every case above and every case of `planted.test.ts`, which this file registers first; so it holds only
  // when the whole file runs.
  it("every minefield of every P7 task fired under a passing plant here or in planted.test.ts", () => {
    const unfired = ALL.flatMap((t) => t.minefields.filter((m) => !fired.has(mineOf(t, m))).map((m) => `${t.id} ${m}`));
    expect(unfired).toEqual([]);
  });

  it("the tasks checked are every task file in this folder", async () => {
    const files = readdirSync(HERE).filter((f) => f.endsWith(".task.ts"));
    const ids = await Promise.all(files.map(idOfFile));
    expect(ids.sort()).toEqual(ALL.map((t) => t.id).sort());
  });
});
