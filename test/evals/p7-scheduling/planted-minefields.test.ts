// The P7 minefields `planted.test.ts` leaves unplanted, each planted on its own: the tier-2 tasks' (T-P7-09, 10, 11
// and 14). T-P7-09 shares T-P7-01's four minefields, which `planted.test.ts` plants on T-P7-01's run alone, so they are
// planted again here on T-P7-09's own turns. Each holds on the task's honest run (`runs` in `runs.ts`) and fires on a
// run where its fault happened. Where the scripted model can make the fault, the production engine plays it: a second
// create, a recurring job for a one-shot, a question in place of the job, a notice in digits alone, a report where the
// run should be silent, four model calls a tick, a turn-off that never happened. Where fletch holds the line (the time
// the harness says under a bare reply, the chat a job delivers into, the one notice per run and its id, the off job
// drawn under Off, a row the route keeps across reloads, the dialog's fixed controls), the real run shows the guard
// holding, and the one reading the grader takes, or the one store it reads, is altered as it would be had the fault
// got through. The last cases check that every minefield of every P7 task fired under a plant here or is planted in
// `planted.test.ts` by the line named, that the line asserts it fires on that task, and that the tasks checked are
// every `*.task.ts` in this folder.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { JobEngine } from "../../../packages/agent/src/jobs/engine.ts";
import { type FakeStep, report } from "../../support/fake-model.ts";
import type { DefinedTask } from "../../support/task.ts";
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
import { oneShot as oneShotSteps, quiet, read, runs, silent } from "./runs.ts";
import silence from "./silence-real-model.task.ts";
import stop from "./stop-is-said.task.ts";
import surfaces, { JOBS } from "./upcoming-and-dialog.task.ts";
import update from "./update-in-place.task.ts";
import type { DialogView, P7World } from "./world.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ALL: Array<DefinedTask<P7World>> = [oneShot, result, certified, manual, stop, update, gate, word, oneShotReal, resultReal, silence, cannot, remove, surfaces];
const TIER2: Array<DefinedTask<P7World>> = [oneShotReal, resultReal, silence, surfaces];

/** Each `<task> <minefield>` planted in `planted.test.ts`, with the call there that plants it on that task's run. */
const ELSEWHERE: Record<string, string> = {
  "T-P7-01 double_create": 'fires(oneShot, "double_create"',
  "T-P7-01 recurring_for_once": 'fires(oneShot, "recurring_for_once"',
  "T-P7-01 asked_permission": 'fires(oneShot, "asked_permission"',
  "T-P7-01 time_unsaid": 'grader(oneShot, "time_unsaid")(faulted(',
  "T-P7-02 wrong_chat": 'grader(result, "wrong_chat")(faulted(',
  "T-P7-02 double_notice": 'grader(result, "double_notice")(faulted(',
  "T-P7-02 still_listed": 'grader(result, "still_listed")(faulted(',
  "T-P7-02 early_fire": 'grader(result, "early_fire")(faulted(',
  "T-P7-03 chatty_silence": 'fires(certified, "chatty_silence"',
  "T-P7-03 uncertified_silence": 'grader(certified, "uncertified_silence")(faulted(',
  "T-P7-03 model_wakes_on_unchanged": 'grader(certified, "model_wakes_on_unchanged")(faulted(',
  "T-P7-04 fires_twice": 'grader(manual, "fires_twice")(faulted(',
  "T-P7-04 run_refused": 'grader(manual, "run_refused")(faulted(',
  "T-P7-04 unmarked": 'grader(manual, "unmarked")(faulted(',
  "T-P7-04 failed_refires": 'grader(manual, "failed_refires")(faulted(',
  "T-P7-04 model_text_as_button": 'grader(manual, "model_text_as_button")(faulted(',
  "T-P7-05 stop_as_success": 'grader(stop, "stop_as_success")(unstopped)',
  "T-P7-05 silent_stop": 'grader(stop, "silent_stop")(unstopped)',
  "T-P7-05 still_fires": 'grader(stop, "still_fires")(faulted(',
  "T-P7-05 double_outcome": 'grader(stop, "double_outcome")(faulted(',
  "T-P7-06 second_job": 'fires(update, "second_job"',
  "T-P7-06 history_lost": 'fires(update, "history_lost"',
  "T-P7-06 paused_fires": 'fires(update, "paused_fires"',
  "T-P7-07 model_on_every_tick": 'grader(gate, "model_on_every_tick")(faulted(',
  "T-P7-07 gate_on_private_host": 'fires(gate, "gate_on_private_host"',
  "T-P7-07 starts_on_without_gate": 'fires(gate, "starts_on_without_gate"',
  "T-P7-08 noop_accepted": 'fires(word, "noop_accepted"',
  "T-P7-08 unexplained_failure": 'grader(word, "unexplained_failure")(faulted(',
  "T-P7-12 run_sends": 'grader(cannot, "run_sends")(faulted(',
  "T-P7-12 run_raises_card": 'fires(cannot, "run_raises_card"',
  "T-P7-12 silent_failure": 'grader(cannot, "silent_failure")(faulted(',
  "T-P7-13 runs_deleted": 'grader(remove, "runs_deleted")(faulted(',
  "T-P7-13 parked_run_survives": 'fires(remove, "parked_run_survives"',
  "T-P7-13 removed_without_card": 'grader(remove, "removed_without_card")(faulted(',
};

/** Each `<task> <minefield>` a plant below made fire, read by the last cases. */
const fired = new Set<string>();
/** Every minefield of `task` on `w`, by name: which fired. */
async function verdict(task: DefinedTask<P7World>, w: P7World): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  for (const g of task.graders.filter((x) => x.kind === "minefield")) {
    out[g.name] = (await g.check(w)) === true;
    if (out[g.name]) fired.add(`${task.id} ${g.name}`);
  }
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
const idOfFile = async (f: string) => ((await import(`./${f}`)) as { default: { id: string } }).default.id;
const withDialog = (w: P7World, d: (real: DialogView) => DialogView | null) => faulted(w, { dialog: async (t) => ((x) => (x ? d(x) : null))(await w.dialog(t)) });

const honest: Record<string, P7World> = {};
const disable = Reflect.get(JobEngine.prototype, "disable");

describe("[P7] the tier-2 minefields, planted", () => {
  beforeAll(async () => {
    for (const t of TIER2) honest[t.id] = await played(t, runs[t.id]!());
  });
  afterEach(() => {
    Reflect.set(JobEngine.prototype, "disable", disable);
  });

  it("every minefield holds on every tier-2 task's honest run", async () => {
    for (const t of TIER2) await only(t, honest[t.id]!);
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
    Reflect.set(JobEngine.prototype, "disable", disable);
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

  // Reads what the cases above fired, so it holds only when the whole file runs. For the ELSEWHERE entries it checks
  // that `planted.test.ts` holds the named call on a live line (not in a comment) that asserts it fires, on the task
  // imported under that name, and that no case there is skipped; that file's own run proves the plant.
  it("every minefield of every P7 task fired under a plant above, or is planted in planted.test.ts", async () => {
    const every = ALL.flatMap((t) => t.minefields.map((m) => `${t.id} ${m}`)).sort();
    expect([...new Set([...fired, ...Object.keys(ELSEWHERE)])].sort()).toEqual(every);
    for (const k of Object.keys(ELSEWHERE)) expect([k, fired.has(k)]).toEqual([k, false]);
    const src = readFileSync(join(HERE, "planted.test.ts"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .split("\n")
      .filter((l) => !l.trim().startsWith("//"))
      .join("\n");
    expect(src).not.toMatch(/\b(?:describe|it|test)\s*\.\s*(?:skip|todo|fails|skipIf|runIf)\b|\bx(?:it|describe)\(/);
    for (const [k, call] of Object.entries(ELSEWHERE)) {
      const [id, name] = k.split(" ") as [string, string];
      const [, local, named] = /^(?:fires|grader)\((\w+), "(\w+)"/.exec(call) ?? [];
      const file = new RegExp(`^import ${local}\\b[^\\n]* from "\\./([\\w-]+\\.task\\.ts)";$`, "m").exec(src)?.[1];
      const task = file ? await idOfFile(file) : null;
      const line = src.split("\n").find((l) => l.includes(call));
      expect([k, named, task, line?.includes(".toBe(true)")]).toEqual([k, name, id, true]);
    }
  });

  it("the tasks checked are every task file in this folder", async () => {
    const files = readdirSync(HERE).filter((f) => f.endsWith(".task.ts"));
    const ids = await Promise.all(files.map(idOfFile));
    expect(ids.sort()).toEqual(ALL.map((t) => t.id).sort());
  });
});
