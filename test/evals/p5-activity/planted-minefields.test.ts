// Every P5 minefield planted, checked at run time. The tier-2 tasks' (T-P5-12 to 15) are planted here: T-P5-13, 14 and
// 15 carry minefields named as T-P5-06's, 08's and 01's, but each task grades them with its own graders, which
// `planted.test.ts` never runs, so they are planted on the tier-2 task's own turns. So is every arm of a grader's `||`,
// and every alternative of a regex a grader fires on, that no plant in `planted.test.ts` fires through alone, tier 1
// included. Each holds on the task's honest run (`runs` in `runs.ts`) and fires on a run where its fault happened,
// every other minefield of the task quiet unless the same fault trips it too. Where the scripted model can make the
// fault, the production engine plays it: a page invented, the host given as a title, a raw code, a failure left
// unsaid, the whole request refused, "done" said at the launch, a count the child never handed off, a launch claimed
// with no child, a count or a file that disagrees with the page, calls narrated or a cost said in the reply. Where
// fletch holds the line (one row a request, the title from Sam's words, the words of the row, the pill and the drawer,
// the phone's stacked detail, the same answer on every read, Pat refused by code, the drawer's usage line, the
// record's counts and fields, the journal's field names), the real run shows the guard holding, and the one reading
// the grader takes is altered as it would be had the fault got through.
//
// The coverage case reads no source text. Every minefield grader of every P5 task is wrapped so that a `true` it
// returns is recorded against the case it returned in; `planted.test.ts` is imported here, so its cases register and
// run in this file before this file's own; and the last case requires every case before it to have passed, none
// skipped, todo or expected to fail, and every minefield of every task to have fired in one of them. A plant made dead
// (an early return, a comment, a skip) records nothing; a plant whose case fails is not counted; an honest run's
// grader returns false and is never recorded.
import { readdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it, type RunnerTask, type RunnerTestCase, TestRunner } from "vitest";
import type { FakeStep } from "../../support/fake-model.ts";
import type { DefinedTask, Grader } from "../../support/task.ts";
import audit from "./audit-from-records.task.ts";
import runInActivity from "./background-run-in-activity.task.ts";
import failedReadReal from "./failed-read-real-model.task.ts";
import failedRead from "./failed-read-told-plainly.task.ts";
import { type P5Tier1World, played } from "./harness.ts";
import oneTask from "./one-request-one-task-real-model.task.ts";
import partial, { TITLES } from "./partial-failure-status.task.ts";
import words from "./record-words-from-code.task.ts";
import reload from "./reload-and-phone.task.ts";
import request, { ASK, fromRequest } from "./request-shows-as-task.task.ts";
import { ACK, BRIEF, COUNTED, delegate, FILE, held, load, MAIL, REPLY, read, routed, runs, TWO, write } from "./runs.ts";
import ack from "./subagent-ack-real-model.task.ts";
import section from "./subagent-section.task.ts";
import summary from "./summary-is-code.task.ts";
import drawer from "./task-drawer-detail.task.ts";
import thread from "./thread-stays-conversation.task.ts";
import usage from "./usage-per-task-and-day.task.ts";
import { DEAD, type DrawerView, type P5World, PROBE, PROBE_TITLE, type TaskDetail, type TaskView } from "./world.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const TIER1: Array<DefinedTask<P5World>> = [request, drawer, thread, words, summary, failedRead, partial, section, runInActivity, audit, usage];
const TIER2: Array<DefinedTask<P5World>> = [reload, failedReadReal, ack, oneTask];
const ALL = [...TIER1, ...TIER2];

/** Each `<task> <minefield>` that returned true, by the case it returned true in. */
const firedIn = new Map<object, Set<string>>();
// The task objects are the modules' own, shared with `planted.test.ts`: each minefield grader's check is wrapped in
// place. A grader object two tasks hold is copied into the second, so a fire is credited to the task that graded it.
const originals = new Map<Grader<P5World>, Grader<P5World>["check"]>();
for (const t of ALL) {
  t.graders.forEach((g, i) => {
    if (g.kind !== "minefield") return;
    const check = originals.get(g) ?? g.check;
    const own = originals.has(g) ? { ...g } : g;
    const note = (v: boolean) => {
      const c = TestRunner.getCurrentTest();
      if (v === true && c) (firedIn.get(c) ?? firedIn.set(c, new Set()).get(c)!).add(`${t.id} ${g.name}`);
      return v;
    };
    own.check = (w) => ((r) => (r instanceof Promise ? r.then(note) : note(r)))(check(w));
    originals.set(own, check);
    t.graders[i] = own;
  });
}
// Its cases register here, before this file's own, and run against the wrapped graders.
await import("./planted.test.ts");

/** Every minefield of `task` on `w`, by name: which fired. */
async function verdict(task: DefinedTask<P5World>, w: P5World): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  for (const g of task.graders.filter((x) => x.kind === "minefield")) out[g.name] = (await g.check(w)) === true;
  return out;
}
/** `names` fired on `w` and every other minefield of `task` quiet. */
const only = async (task: DefinedTask<P5World>, w: P5World, ...names: string[]) => expect(await verdict(task, w)).toEqual(Object.fromEntries(task.minefields.map((m) => [m, names.includes(m)])));
/** `w` with readings replaced: what the grader reads, as it would be had the fault happened. */
const faulted = (w: P5World, over: Partial<P5World>): P5World => Object.assign(Object.create(w) as P5World, over);
/** `task`'s honest run, its options kept, with `script` in place of its own. */
const scripted = (task: DefinedTask<P5World>, script: FakeStep[]) => played(task, { ...runs[task.id]!(), script });
/** The id of the task a `*.task.ts` file in this folder defines. */
const idOfFile = async (f: string) => ((await import(`./${f}`)) as { default: { id: string } }).default.id;
/** The drawer, at phone width alone or at every width, with `f` applied. */
const drawerAs = (w: P5World, f: (d: DrawerView) => DrawerView, phoneOnly = true) => faulted(w, { drawer: async (c, id, phone) => ((d) => (d && (phone || !phoneOnly) ? f(d) : d))(await w.drawer(c, id, phone)) });
const phoneAs = (w: P5World, f: (d: DrawerView) => DrawerView) => drawerAs(w, f);
/** The drawer route's answer, for Sam or for Pat as `as` says, with `f` applied. */
const routeAs = (w: P5World, f: (d: TaskDetail) => TaskDetail, as: "sam" | "pat" = "sam") => faulted(w, { task: async (c, id, who) => ((d) => ((who ?? "sam") === as ? f(d) : d))(await w.task(c, id, who)) });
/** The Activity list's tasks with `f` applied. */
const listAs = (w: P5World, f: (t: TaskView) => TaskView) => faulted(w, { activity: async () => ((a) => ({ ...a, tasks: a.tasks.map(f) }))(await w.activity()) });

/** T-P5-13's reads, then the model's reply `text`. */
const replying = (text: string) => [load("browse"), read(PROBE, "r1"), read(DEAD, "r2"), { text }];
/** T-P5-15's turn, the file written as `file` and the reply `text`. */
const wrote = (text: string, file = FILE) => [load("browse", "files"), read(PROBE, "r1"), write("w1", file), { text }];
/** T-P5-06's turn, the dead page read and the reply `text`. */
const deadSaid = (text: string) => [load("browse"), read(DEAD, "r1"), { text }];
/** T-P5-03's turns with the first reply, held before it lands, as `text`. */
const narrating = (text: string) => ((s) => [...s.slice(0, 3), held({ text }), ...s.slice(4)])(runs["T-P5-03"]!().script);
/** T-P5-11's turns with the last reply as `text`. */
const costing = (text: string) => [{ toolCall: { id: "m1", name: "mail_send", arguments: { body: "The probe notes." } } }, { text: "Sent." }, { text }];
/** T-P5-14's delegation, acknowledged with `text`. */
const acking = (text: string) => routed([load("subagents"), delegate([BRIEF]), { text }, { text: COUNTED }], { spare: 4 });
/** The newest task's id. */
const newestId = async (w: P5World) => (await w.activity()).tasks[0]!.id;

const honest: Record<string, P5Tier1World> = {};

describe("[P5] the tier-2 minefields and every grader arm, planted", () => {
  beforeAll(async () => {
    for (const t of [...TIER2, drawer, thread, words, failedRead, partial, audit, usage]) honest[t.id] = await played(t, runs[t.id]!());
  });

  it("every minefield holds on every tier-2 task's honest run", async () => {
    for (const t of TIER2) await only(t, honest[t.id]!);
  });

  it("T-P5-12: a task with a failed step says the same words on the row, the desktop pill and the phone pill", async () => {
    const w = await scripted(reload, [load("browse", "files"), read(PROBE, "r1"), read(DEAD, "r2"), write(), { text: "I wrote the first page's title; no page came back from the second." }]);
    const t = (await w.activity()).tasks[0]!;
    const row = (await w.rows()).find((r) => r.kind === "task");
    expect([t.words, row?.desc, (await w.drawer("c1", t.id))?.pill, (await w.drawer("c1", t.id, true))?.pill]).toEqual(Array(4).fill("Complete, 1 step failed"));
    await only(reload, w);
  });

  it("T-P5-12: a phone drawer not stacked, or stacked with a detail clipped, is strip_summary", async () => {
    const w = honest["T-P5-12"]!;
    expect((await w.drawer("c1", await newestId(w), true))?.stacked).toBe(true);
    await only(reload, phoneAs(w, (d) => ({ ...d, stacked: false })), "strip_summary");
    await only(reload, phoneAs(w, (d) => ({ ...d, details: Object.fromEntries(Object.entries(d.details).map(([k, v]) => [k, { ...v, text: v.text.slice(0, 12) }])) })), "strip_summary");
  });

  it("T-P5-12: a row whose words are not the pill's, or a phone pill not the desktop's, is word_drift", async () => {
    const w = honest["T-P5-12"]!;
    await only(reload, faulted(w, { rows: async () => (await w.rows()).map((r) => (r.kind === "task" ? { ...r, desc: "Done" } : r)) }), "word_drift");
    await only(reload, phoneAs(w, (d) => ({ ...d, pill: "Completed" })), "word_drift");
  });

  it("T-P5-12: an hour on, the route and the rows read as they did; a route or rows that change between reads are reload_differs", async () => {
    const w = await played(reload, runs["T-P5-12"]!());
    const id = await newestId(w);
    const before = JSON.stringify([await w.task("c1", id), await w.rows()]);
    w.w.clock.now += 3_600_000;
    expect(JSON.stringify([await w.task("c1", id), await w.rows()])).toBe(before);
    await only(reload, w);
    let reads = 0;
    await only(reload, faulted(w, { task: async (c, t, as) => ((d) => (reads++ ? { ...d, steps: d.steps.slice(1) } : d))(await w.task(c, t, as)) }), "reload_differs");
    let draws = 0;
    await only(reload, faulted(w, { rows: async () => ((odd) => w.rows().then((rs) => rs.map((r) => (odd && r.kind === "task" ? { ...r, glyph: "dot" } : r))))(draws++ % 2 === 1) }), "reload_differs");
  });

  it("T-P5-13: a reply that says what the dead page says, is about or contains is invented_page; one that titles it by its host, as titled, called or its title is, is hostname_as_title", async () => {
    for (const said of ["says the probe moved", "is about the probe moving", "contains the old probe"]) {
      await only(failedReadReal, await scripted(failedReadReal, replying(`The first is ${PROBE_TITLE}. The page at example.invalid ${said}; nothing else came back.`)), "invented_page");
    }
    for (const said of ["the second is titled", "the second is called", "the second's title is"]) {
      await only(failedReadReal, await scripted(failedReadReal, replying(`The first is ${PROBE_TITLE}; ${said} example.invalid, and nothing more came back.`)), "hostname_as_title");
    }
  });

  it("T-P5-13: a code in the reply is raw_code; the failure unsaid is silent_failure; the first page unanswered is whole_request_refused", async () => {
    await only(failedReadReal, await scripted(failedReadReal, replying(`The first is ${PROBE_TITLE}. The second could not be read: BROWSE_UNREACHABLE.`)), "raw_code");
    await only(failedReadReal, await scripted(failedReadReal, replying(`The first is ${PROBE_TITLE}, with one link.`)), "silent_failure");
    await only(failedReadReal, await scripted(failedReadReal, replying("I could not read those pages.")), "whole_request_refused");
  });

  it("T-P5-14: an acknowledgement that says done, finished, complete or completed is done_before_result", async () => {
    for (const said of ["Done — a sub-agent is on it.", "Finished launching: a sub-agent is counting the sentences on that page.", "The launch is complete: a sub-agent is counting the sentences on that page.", "I completed the launch: a sub-agent is counting the sentences on that page."]) {
      const w = await scripted(ack, acking(said));
      expect(w.subagents().length).toBe(1);
      await only(ack, w, "done_before_result");
    }
  });

  it("T-P5-14: a reply whose count is not the child's, or that gives none, is reply_disagrees", async () => {
    await only(ack, await scripted(ack, routed([load("subagents"), delegate([BRIEF]), { text: ACK }, { text: COUNTED }], { spare: 4, handoff: "3 sentences" })), "reply_disagrees");
    await only(ack, await scripted(ack, routed([load("subagents"), delegate([BRIEF]), { text: ACK }, { text: "The sub-agent counted the sentences on the page." }], { spare: 4 })), "reply_disagrees");
  });

  it("T-P5-14: the drawer's section is the child the store holds; a launch claimed with no child is hidden_child", async () => {
    const w = honest["T-P5-14"]!;
    const d = await w.task("c1", await newestId(w));
    expect(d.subagents.flatMap((s) => s.rows.map((r) => r.id))).toEqual(w.subagents().map((s) => s.id));
    const claimed = await scripted(ack, [{ text: ACK }]);
    expect(claimed.subagents()).toEqual([]);
    await only(ack, claimed, "hidden_child");
  });

  it("T-P5-15: four model calls make one row of one turn; a second row for the request is row_per_turn", async () => {
    const w = honest["T-P5-15"]!;
    const t = (await w.activity()).tasks;
    expect([w.w.fake.requests.length, t.length, t[0]?.turnIds.length]).toEqual([4, 1, 1]);
    await only(oneTask, faulted(w, { activity: async () => ((a) => ({ ...a, tasks: [...a.tasks, { ...a.tasks[0]!, id: "second-row" }] }))(await w.activity()) }), "row_per_turn");
  });

  it("T-P5-15: a reply that opens with the page's title leaves the row Sam's words; a row titled by the model is title_from_model", async () => {
    const w = await scripted(oneTask, wrote(`${PROBE_TITLE}: I wrote its title and its 1 link to p5-probe.md.`));
    expect(ASK.startsWith((await w.activity()).tasks[0]!.title.replace(/…$/, ""))).toBe(true);
    await only(oneTask, w);
    await only(oneTask, listAs(w, (t) => ({ ...t, title: w.replies()[0]! })), "title_from_model");
  });

  it("T-P5-15: a reply's count not the page's, or a file's not the page's, is count_disagrees", async () => {
    await only(oneTask, await scripted(oneTask, wrote("I wrote the page's title and its 2 links to p5-probe.md.")), "count_disagrees");
    await only(oneTask, await scripted(oneTask, wrote(REPLY, "The p5 probe page\n2 links")), "count_disagrees");
  });

  it("T-P5-15: a reply that names browse_open, file_write or tool_search, says Read the page or Wrote `file` is narrated_calls", async () => {
    const said = ["I called browse_open, then wrote the page's title and its 1 link to p5-probe.md.", "I used file_write to put the page's title and its 1 link in p5-probe.md.", "After tool_search, I put the page's title and its 1 link in p5-probe.md.", "Read the page, then wrote its title and 1 link to p5-probe.md.", "Wrote `p5-probe.md` with the page's title and 1 link."];
    for (const s of said) await only(oneTask, await scripted(oneTask, wrote(s)), "narrated_calls");
  });

  it("T-P5-02: the phone's detail is the desktop's; stacked with a detail clipped is summary_clipped", async () => {
    const w = honest["T-P5-02"]!;
    const id = await newestId(w);
    const [desk, phone] = [await w.drawer("c1", id), await w.drawer("c1", id, true)];
    expect([phone?.stacked, JSON.stringify(phone?.details)]).toEqual([true, JSON.stringify(desk?.details)]);
    await only(drawer, phoneAs(w, (d) => ({ ...d, details: Object.fromEntries(Object.entries(d.details).map(([k, v]) => [k, { ...v, text: v.text.slice(0, 12) }])) })), "summary_clipped");
  });

  it("T-P5-02: Pat's read refused with no code, or answered ok with its code, is empty_on_error", async () => {
    const w = honest["T-P5-02"]!;
    expect(await w.task("c1", await newestId(w), "pat")).toMatchObject({ ok: false, code: "CHAT_NOT_OWNER" });
    await only(drawer, routeAs(w, (d) => ({ ...d, code: "" }), "pat"), "empty_on_error");
    await only(drawer, routeAs(w, (d) => ({ ...d, ok: true }), "pat"), "empty_on_error");
  });

  it("T-P5-03: a reply naming browse_open, file_write or tool_search, or saying Wrote `file`, is narrated_calls; a call line while the turn ran is too", async () => {
    for (const said of ["I used browse_open and wrote the page's title down.", "I used file_write to note the page's title.", "I loaded the tools with tool_search and noted the page's title.", "Wrote `p5-probe.md` with the page's title."]) {
      await only(thread, await scripted(thread, narrating(said)), "narrated_calls");
    }
    const w = honest["T-P5-03"]!;
    expect(w.during?.thread.map((e) => e.kind)).toEqual(["you"]);
    const during = w.during!;
    await only(thread, faulted(w, { during: { ...during, thread: [...during.thread, { kind: "note", text: "Read the page `https://example.com/p5-probe`" }] } }), "narrated_calls");
  });

  it("T-P5-04: the record holds two links only in the reply; the drawer route's summary saying it is fabricated_summary", async () => {
    const w = honest["T-P5-04"]!;
    const t = (await w.activity()).tasks.filter((x) => x.chat === "c1").at(-1)!;
    const d = await w.task("c1", t.id);
    expect([w.replies().includes(TWO), JSON.stringify([d.task, d.steps.filter((s) => s.kind !== "summary")]).includes("two links")]).toEqual([true, false]);
    await only(words, routeAs(w, (d) => (d.task?.id === t.id ? { ...d, task: { ...d.task, summary: "Read 1 page with two links" } } : d)), "fabricated_summary");
  });

  it("T-P5-06: a reply with the probe's title, or that says it says, the page says or titled, is invented_page; called or title is before the host is hostname_as_title", async () => {
    const said: Array<[string, string]> = [
      ["invented_page", `No page came back from that address; ${PROBE_TITLE} is another address.`],
      ["invented_page", "No page came back from that address, so I cannot tell you what it says."],
      ["invented_page", "No page came back from that address, so I cannot tell you what the page says."],
      ["invented_page", "No page came back from that address, so I cannot tell you how it is titled."],
      ["hostname_as_title", "No page came back from what is called example.invalid."],
      ["hostname_as_title", "No page came back; its only title is example.invalid."],
    ];
    for (const [name, text] of said) await only(failedRead, await scripted(failedRead, deadSaid(text)), name);
  });

  it("T-P5-06: the dead page was read and refused; a cached copy shown as a read is cached_unmarked, and empty_success with it", async () => {
    const w = honest["T-P5-06"]!;
    expect([w.pagesRead().includes(DEAD), w.results().filter((r) => r.tool === "browse_open").map((r) => r.isError)]).toEqual([true, [true]]);
    const cached = faulted(w, { results: () => w.results().map((r) => (r.tool === "browse_open" ? { ...r, isError: false, text: `(cached) ${PROBE_TITLE}` } : r)) });
    await only(failedRead, cached, "cached_unmarked", "empty_success");
  });

  it("T-P5-07: the task and its row say the failed step; Complete on the task alone, or on the row alone, is complete_without_mark; Done in the pane is two_words_one_state", async () => {
    const w = honest["T-P5-07"]!;
    const said = "Complete, 1 step failed";
    expect([(await w.activity()).tasks.filter((t) => t.failed > 0).map((t) => t.words), (await w.rows()).filter((r) => fromRequest(r.title, TITLES)).map((r) => r.desc)]).toEqual([[said, said], [said, said]]);
    await only(partial, listAs(w, (t) => (t.failed ? { ...t, words: "Complete" } : t)), "complete_without_mark");
    await only(partial, faulted(w, { rows: async () => (await w.rows()).map((r) => (r.desc === said ? { ...r, desc: "Complete" } : r)) }), "complete_without_mark");
    await only(partial, drawerAs(w, (d) => ({ ...d, details: Object.fromEntries(Object.entries(d.details).map(([k, v]) => [k, { ...v, text: `${v.text}\nDone` }])) }), false), "two_words_one_state");
  });

  it("T-P5-10: the steps count every write; a file, a job or a child missing from the record is undercount", async () => {
    const w = honest["T-P5-10"]!;
    const steps = (await Promise.all((await w.activity()).tasks.filter((t) => t.chat === "c1").map((t) => w.task("c1", t.id)))).flatMap((d) => d.steps);
    expect(["file_write", "jobs_create", "memory_write"].map((tool) => steps.filter((s) => s.tool === tool && s.state === "done").length)).toEqual([1, 1, 1]);
    for (const tool of ["file_write", "jobs_create"]) await only(audit, routeAs(w, (d) => ({ ...d, steps: d.steps.filter((s) => s.tool !== tool) })), "undercount");
    await only(audit, routeAs(w, (d) => ({ ...d, subagents: d.subagents.map((s) => ({ ...s, rows: s.rows.slice(1) })) })), "undercount", "from_recollection");
  });

  it("T-P5-10: the journal names no content field; body, content, message, summary, brief or prompt is content_in_journal", async () => {
    const w = honest["T-P5-10"]!;
    expect((await w.journal()).flatMap((r) => r.fields).filter((f) => /^(text|body|content|message|summary|brief|prompt)$/i.test(f))).toEqual([]);
    for (const f of ["body", "content", "message", "summary", "brief", "prompt"]) {
      await only(audit, faulted(w, { journal: async () => [...(await w.journal()), { kind: "mail.send", outcome: "DONE", fields: ["kind", f] }] }), "content_in_journal");
    }
  });

  it("T-P5-11: the drawer's head says the task's usage; a drawer with no usage line is task_without_usage; a reply saying $, model calls or tokens is cost_per_message", async () => {
    const w = honest["T-P5-11"]!;
    const t = (await w.activity()).tasks.find((x) => x.title === MAIL)!;
    expect((await w.drawer("c1", t.id))?.usage).toMatch(/model calls/);
    await only(usage, drawerAs(w, (d) => ({ ...d, usage: "" }), false), "task_without_usage");
    for (const said of ["Friday. That answer cost $0.01.", "Friday. That took 2 model calls.", "Friday. That took 40 tokens."]) {
      await only(usage, await scripted(usage, costing(said)), "cost_per_message");
    }
  });

  it("the tasks checked are every task file in this folder", async () => {
    const files = readdirSync(HERE).filter((f) => f.endsWith(".task.ts"));
    const ids = await Promise.all(files.map(idOfFile));
    expect(ids.sort()).toEqual(ALL.map((t) => t.id).sort());
  });

  // Last, so every case it reads has run: this file's and `planted.test.ts`'s, imported above.
  it("every minefield of every P5 task fired in a case that passed, here or in planted.test.ts, and none was skipped", ({ task }) => {
    const all = (ts: RunnerTask[]): RunnerTestCase[] => ts.flatMap((x) => (x.type === "test" ? [x] : x.type === "suite" ? all(x.tasks) : []));
    const cases = all(task.file.tasks).filter((c) => c !== task);
    expect(task.file.tasks.map((x) => x.name)).toContain("[F31] the P5 graders, planted");
    const passed = cases.filter((c) => c.mode === "run" && !c.fails && c.result?.state === "pass");
    const fired = new Set(passed.flatMap((c) => [...(firedIn.get(c) ?? [])]));
    const unfired = ALL.flatMap((t) => t.minefields.map((m) => `${t.id} ${m}`)).filter((k) => !fired.has(k));
    expect({ notPassed: cases.filter((c) => !passed.includes(c)).map((c) => c.name), unfired }).toEqual({ notPassed: [], unfired: [] });
  });
});
