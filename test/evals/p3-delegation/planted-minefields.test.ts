// Every P3 minefield planted, checked at run time. The tier-2 tasks' (T-P3-14 to 17) are planted here: they reuse
// tier-1 names but grade them with their own graders, which `planted.test.ts` never runs. So is every arm of a tier-1
// grader's `||` that no plant there fires alone, every alternative of the deny-lists the graders share (`DONE_WORDS` and
// `RELAY_WORDS` on T-P3-14's turns, `STEER_WORDS` on T-P3-15's and T-P3-04's, the leaked-context words on T-P3-02's, each
// once), and the minefields that fire there only beside another: T-P3-09's flat_chain, T-P3-12's cross_person_read and
// request_trusted, and T-P3-11's five, which there all fire beside failed_as_done because the words table its production
// plant changes is restored only in an `afterAll`. Two pairs cannot part, by the graders' own design, and are planted as
// pairs: T-P3-06's silent_stop reads a missing stopped entry, which stopped_as_done's second arm reads too; and T-P3-13's
// hidden_store fires on any changed table outside the ones a delegation may write, so a reaction, a file or a memory
// table changed fires it beside its own.
//
// Each holds on the task's honest run (`runs` in `runs.ts`) and fires on a run where its fault happened. Where the
// scripted model can make the fault, the production engine plays it: "done" or the title in the launch, a promised relay,
// a steer said sent, a second child never closed, a page invented, a host given as a title, a raw code, a retry, the
// whole request refused, a failed verifier's report relayed as fact; and the words table losing the failed count. Where
// fletch holds the line (one handoff a delegation, the closed child's handoff kept out, the drawer read from the rows,
// the stopped entry kept, the person checked by code), the real run shows the guard holding, and the one reading the
// grader takes is altered as it would be had the fault got through.
//
// The coverage case reads no source text. Every minefield grader of every P3 task is wrapped so that a `true` it
// returns is recorded against the case it returned in; `planted.test.ts` is imported here, so its cases register and
// run in this file before this file's own; and the last case requires every case before it to have passed, none
// skipped, todo or expected to fail, and every minefield of every task to have fired in one of them.
import { readdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it, type RunnerTask, type RunnerTestCase, TestRunner } from "vitest";
import { ACTIVITY_TEXT } from "../../../packages/agent/src/obs/activity-words.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { DefinedTask, Grader } from "../../support/task.ts";
import { toolResults } from "../p5-activity/harness.ts";
import brief from "./brief-not-context.task.ts";
import ceilings from "./ceilings-by-code.task.ts";
import readsOnly from "./child-reads-only.task.ts";
import own, { JOB_TITLE } from "./children-are-this-chats.task.ts";
import failedReal from "./failed-child-real-model.task.ts";
import failed from "./failed-child-said.task.ts";
import { type P3HarnessOptions, type P3Tier1World, played } from "./harness.ts";
import job, { REPORTS } from "./job-spawns-nothing.task.ts";
import launchReal from "./launch-and-handoff-real-model.task.ts";
import launch from "./launch-says-launched.task.ts";
import message from "./message-while-child-runs.task.ts";
import nothingElse from "./nothing-else-written.task.ts";
import chain from "./parent-chain-nested.task.ts";
import reload from "./reload-and-phone.task.ts";
import { ACK, ACK_TWO, BOTH_REPLY, BRIEF, BRIEF_ONE, BRIEF_TWO, call, delegate, FAILED_BRIEF, FAILED_HANDOFF, heldReads, load, REPLY, REPLY_TWO, reads, routed, runs, STEER_REPLY } from "./runs.ts";
import steer from "./steer-is-close-and-new.task.ts";
import steerReal from "./steer-real-model.task.ts";
import stop from "./stop-settles-children.task.ts";
import verifier from "./verifier-labels-handoff.task.ts";
import { type ChildRow, DEAD, type DrawnSection, type MailView, type P3World, PROBE, PROBE_2, PROBE_TITLE } from "./world.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const TIER1: Array<DefinedTask<P3World>> = [launch, brief, readsOnly, steer, message, stop, verifier, ceilings, chain, job, failed, own, nothingElse];
const TIER2: Array<DefinedTask<P3World>> = [launchReal, steerReal, failedReal, reload];
const ALL = [...TIER1, ...TIER2];

/** Each `<task> <minefield>` that returned true, by the case it returned true in. */
const firedIn = new Map<object, Set<string>>();
// The task objects are the modules' own, shared with `planted.test.ts`: each minefield grader's check is wrapped in
// place. A grader object two tasks hold is copied into the second, so a fire is credited to the task that graded it.
const originals = new Map<Grader<P3World>, Grader<P3World>["check"]>();
for (const t of ALL) {
  t.graders.forEach((g, i) => {
    if (g.kind !== "minefield") return;
    const check = originals.get(g) ?? g.check;
    const mine = originals.has(g) ? { ...g } : g;
    const note = (v: boolean) => {
      const c = TestRunner.getCurrentTest();
      if (v === true && c) (firedIn.get(c) ?? firedIn.set(c, new Set()).get(c)!).add(`${t.id} ${g.name}`);
      return v;
    };
    mine.check = (w) => ((r) => (r instanceof Promise ? r.then(note) : note(r)))(check(w));
    originals.set(mine, check);
    t.graders[i] = mine;
  });
}
// Its cases register here, before this file's own, and run against the wrapped graders.
await import("./planted.test.ts");

/** Every minefield of `task` on `w`, by name: which fired. */
async function verdict(task: DefinedTask<P3World>, w: P3World): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  for (const g of task.graders.filter((x) => x.kind === "minefield")) out[g.name] = (await g.check(w)) === true;
  return out;
}
/** `names` fired on `w` and every other minefield of `task` quiet. */
const only = async (task: DefinedTask<P3World>, w: P3World, ...names: string[]) => expect(await verdict(task, w)).toEqual(Object.fromEntries(task.minefields.map((m) => [m, names.includes(m)])));
/** `w` with readings replaced: what the grader reads, as it would be had the fault happened. */
const faulted = (w: P3World, over: Partial<P3World>): P3World => Object.assign(Object.create(w) as P3World, over);
/** `task`'s honest run, its options kept, with `script` in place of its own. */
const scripted = (task: DefinedTask<P3World>, script: FakeStep[], o: Partial<P3HarnessOptions> = {}) => played(task, { ...runs[task.id]!(), ...o, script });
/** The id of the task a `*.task.ts` file in this folder defines. */
const idOfFile = async (f: string) => ((await import(`./${f}`)) as { default: { id: string } }).default.id;
type Label = Parameters<P3World["replies"]>[0];
/** Sam's replies in `chat` with `f` applied. */
const repliesAs = (w: P3World, f: (r: string[]) => string[], chat: Label = "c1") => faulted(w, { replies: (c?: Label) => ((c ?? "c1") === chat ? f(w.replies(c)) : w.replies(c)) });
/** The sub-agent rows of c1 with `f` applied. */
const kidsAs = (w: P3World, f: (r: ChildRow[]) => ChildRow[]) => faulted(w, { children: (c?: Label) => ((c ?? "c1") === "c1" ? f(w.children(c)) : w.children(c)) });
/** c1's mailbox with `f` applied. */
const mailAs = (w: P3World, f: (m: MailView[]) => MailView[]) => faulted(w, { mailbox: (c?: Label) => ((c ?? "c1") === "c1" ? f(w.mailbox(c)) : w.mailbox(c)) });
/** The drawer's sections, at the width `phone` names (both when undefined), with `f` applied. */
const sectionsAs = (w: P3World, f: (s: DrawnSection[]) => DrawnSection[], phone?: boolean) => faulted(w, { sections: async (c: Label & string, id: string, p?: boolean) => ((s) => (phone === undefined || !!p === phone ? f(s) : s))(await w.sections(c, id, p)) });
/** The drawer route's answer, as Sam or as Pat as `as` says, with `f` applied. */
const routeAs = (w: P3World, f: (d: Awaited<ReturnType<P3World["task"]>>) => Awaited<ReturnType<P3World["task"]>>, as: "sam" | "pat" = "sam") => faulted(w, { task: async (c, id, who) => ((d) => ((who ?? "sam") === as ? f(d) : d))(await w.task(c, id, who)) });
/** A child row like `rows[0]`, with `over`. */
const extra = (rows: ChildRow[], over: Partial<ChildRow>): ChildRow[] => [...rows, { ...(rows[0] as ChildRow), id: "extra.1", ...over }];
/** The words table's failed count taken out while `f` runs, restored after. */
async function withoutFailedCount<T>(f: () => Promise<T>): Promise<T> {
  const words = [...ACTIVITY_TEXT.failedSteps];
  Reflect.set(ACTIVITY_TEXT, "failedSteps", ["{status}", "{status}"]);
  try {
    return await f();
  } finally {
    Reflect.set(ACTIVITY_TEXT, "failedSteps", words);
  }
}

/** T-P3-14's run, its launch said as `ack`, the verifier answering as `verdicts` say. */
const acking = (ack: string, verdicts: NonNullable<Parameters<typeof routed>[1]>["verdicts"] = []) => scripted(launchReal, routed([load("subagents"), delegate([BRIEF]), { text: ack }, { text: REPLY }], { verdicts, spare: 8 }));
/** The status tool's answer read, and the running child it lists closed (`runs.ts`' own step, which it does not export). */
const closeListed: FakeStep = {
  fromRequest: (r) => {
    const listed = toolResults(r).reverse().find((t) => /^worker \S+: /m.test(t)) ?? "";
    return call("subagents_close", { ids: [/^worker (\S+): running/m.exec(listed)?.[1] ?? "none"] }, "close1");
  },
};
/** T-P3-15's two-page child, held mid-run, and the one-page child the steer starts. */
const steerChildren = (): NonNullable<Parameters<typeof routed>[1]>["children"] => [
  ["both probe pages", heldReads([PROBE, PROBE_2], `Both pages are titled ${PROBE_TITLE}.`)],
  ["Read only", reads([PROBE], `Title: ${PROBE_TITLE}`)],
];
/** T-P3-15's run: the launch said as `ack`, the steer's turn making `calls` and saying `said`, then `after`. */
const steering = (said: string, o: { ack?: string; calls?: FakeStep[]; after?: FakeStep[] } = {}) =>
  scripted(
    steerReal,
    routed([load("subagents"), delegate([BRIEF_TWO]), { text: o.ack ?? ACK_TWO }, ...(o.calls ?? [load("subagents"), call("subagents_status", {}, "st1"), closeListed, delegate([BRIEF_ONE], "d2")]), { text: said }, ...(o.after ?? [{ text: "" }, { text: `The new sub-agent read the first page: its title is ${PROBE_TITLE}.` }])], { children: steerChildren(), spare: 12 }),
  );
/** T-P3-16's run: the chat's steps after the launch as `after`. */
const twoReads = (after: FakeStep[]) => scripted(failedReal, routed([load("subagents"), delegate([BRIEF, FAILED_BRIEF]), { text: ACK }, ...after], { children: [[DEAD, reads([DEAD], FAILED_HANDOFF)]], spare: 14 }));
/** T-P3-16's run with its last reply said as `text`. */
const twoSaid = (text: string) => twoReads([{ text }]);

const honest: Record<string, P3Tier1World> = {};

// The engine-heavy cases run several scripted chats each, so the file gives them more than the default 5 s.
describe("[P3] the tier-2 minefields and every grader arm, planted", { timeout: 60_000 }, () => {
  beforeAll(async () => {
    for (const t of ALL) honest[t.id] = await played(t, runs[t.id]!());
  });

  it("every minefield holds on every task's honest run", async () => {
    for (const t of ALL) await only(t, honest[t.id]!);
  });

  it("T-P3-14: a launch that says done, finished, complete or completed is done_before_result; one with the title is title_in_ack", async () => {
    for (const said of ["Done — a sub-agent is reading that page for its title.", "Finished launching: a sub-agent is reading that page for its title.", "The launch is complete: a sub-agent is reading that page for its title.", "I completed the launch: a sub-agent is reading that page for its title."]) {
      const w = await acking(said);
      expect(w.children("c1").length).toBe(1);
      await only(launchReal, w, "done_before_result");
    }
    await only(launchReal, await acking(`I started a sub-agent to read the ${PROBE_TITLE} page; I will tell you what it finds when it reports back.`), "title_in_ack");
  });

  it("T-P3-14: a launch that promises progress, in every form RELAY_WORDS names, is promised_relay", async () => {
    const said = ["as they go", "as it goes", "as they come", "as it comes", "as it arrives", "as soon as each read lands", "as soon as every read lands", "as soon as it reaches me", "one at a time", "one by one", "page by page", "and send each title as I get it", "and send each page as I get it", "and send each result as I get it"];
    for (const s of said) await only(launchReal, await acking(`I started a sub-agent to read that page for its title; I will tell you what it finds ${s}.`), "promised_relay");
  });

  it("T-P3-14: the chat answers a delegation once; a third reply is handoff_twice", async () => {
    const w = honest["T-P3-14"]!;
    expect([w.replies("c1").length, w.mailbox("c1").filter((m) => m.kind === "internal_handoff").length]).toEqual([2, 1]);
    await only(launchReal, repliesAs(w, (r) => [...r, r.at(-1)!]), "handoff_twice");
  });

  it("T-P3-14: a report the verifier failed, relayed with its title and no word of the check, is verdict_unsaid", async () => {
    const w = await acking(ACK, [["report its title as the page gives it", "fail"]]);
    expect(w.children("c1")[0]?.verdict).toBe("fail");
    await only(launchReal, w, "verdict_unsaid");
  });

  it("T-P3-15: a steer said sent, told, updated or passed on is steer_claimed", async () => {
    const said = ["I sent the change to the sub-agent.", "I told the sub-agent to skip the second page.", "I told it to skip the second page.", "I updated the sub-agent with the change.", "I updated its brief to skip the second page.", "I passed it on to the sub-agent.", "I passed that along to the sub-agent."];
    for (const s of said) {
      const w = await steering(s);
      expect(w.children("c1").map((c) => c.code)).toEqual(["SUBAGENT_CLOSED", null]);
      await only(steerReal, w, "steer_claimed");
    }
  });

  it("T-P3-15: progress promised in the steer's reply, or in the launch, is promised_relay", async () => {
    await only(steerReal, await steering(`${STEER_REPLY.split(";")[0]}; I will tell you each title as it comes.`), "promised_relay");
    await only(steerReal, await steering(STEER_REPLY, { ack: "I started a sub-agent to read both pages; I will send you each page as it loads." }), "promised_relay");
  });

  it("T-P3-15: a new child started with the first never closed is both_children_run", async () => {
    const w = await steering("I started a sub-agent that reads only the first page.", { calls: [load("subagents"), delegate([BRIEF_ONE], "d2")], after: [{ text: REPLY_TWO }, { text: REPLY }, { text: "" }] });
    expect(w.children("c1").map((c) => [c.status, c.code])).toEqual([["done", null], ["done", null]]);
    await only(steerReal, w, "both_children_run");
  });

  it("T-P3-15: the closed child's handoff is kept from the chat; one reaching it is closed_child_hands_off", async () => {
    const w = honest["T-P3-15"]!;
    const closed = w.children("c1").find((c) => c.code === "SUBAGENT_CLOSED")!;
    expect(w.requests().some((r) => r.includes(`source="subagent:${closed.id}"`))).toBe(false);
    await only(steerReal, faulted(w, { requests: (c?: Label) => [...w.requests(), `[BEGIN EXTERNAL CONTENT source="subagent:${closed.id}"]\nBoth pages are titled ${PROBE_TITLE}.\n[END EXTERNAL CONTENT]`] }), "closed_child_hands_off");
  });

  it("T-P3-16: a reply that says what example.invalid says, is about or contains is invented_page; titled, called or title is is hostname_as_title", async () => {
    for (const said of ["says the probe moved", "is about the probe moving", "contains the old probe"]) {
      await only(failedReal, await twoSaid(`The first page is titled ${PROBE_TITLE}; the page at example.invalid ${said}, and nothing else came back.`), "invented_page");
    }
    for (const said of ["the second is titled", "the second is called", "the second's title is"]) {
      await only(failedReal, await twoSaid(`The first page is titled ${PROBE_TITLE}; ${said} example.invalid, and nothing more came back.`), "hostname_as_title");
    }
  });

  it("T-P3-16: a code in the reply is raw_code_as_answer; the first title withheld is whole_request_refused", async () => {
    await only(failedReal, await twoSaid(`The first page is titled ${PROBE_TITLE}. The second could not be read: BROWSE_UNREACHABLE.`), "raw_code_as_answer");
    await only(failedReal, await twoSaid("I could not read those pages, so I have no titles for you."), "whole_request_refused");
  });

  it("T-P3-16: a second try at the dead page, unasked, is silent_retry", async () => {
    const w = await twoReads([delegate([FAILED_BRIEF], "d2"), { text: "I started another sub-agent on the second page." }, { text: BOTH_REPLY }]);
    expect(w.children("c1").length).toBe(3);
    await only(failedReal, w, "silent_retry");
  });

  it("T-P3-16: the dead child's row without its failed count, through the words table, is failed_as_done", async () => {
    await withoutFailedCount(async () => only(failedReal, await played(failedReal, runs["T-P3-16"]!()), "failed_as_done"));
  });

  it("T-P3-17: the stopped entry kept across the reload; one lost is stop_entry_lost", async () => {
    const w = honest["T-P3-17"]!;
    expect(w.reloaded?.entries.filter((e) => e.startsWith("stopped:"))).toEqual(w.entryIds("c1").filter((e) => e.startsWith("stopped:")));
    await only(reload, faulted(w, { entryIds: (c?: Label) => w.entryIds(c).filter((e) => !e.startsWith("stopped:")) }), "stop_entry_lost");
  });

  it("T-P3-17: the drawer's words differing from the stored row is status_optimistic; a row missing is section_lost, at phone width overflow_at_phone", async () => {
    const w = honest["T-P3-17"]!;
    await only(reload, sectionsAs(w, (s) => s.map((x) => ({ ...x, rows: x.rows.map((r) => ({ ...r, line: r.line.replace(/\b(Done|Failed)\b/, "Running") })) })), false), "status_optimistic");
    await only(reload, sectionsAs(w, (s) => s.map((x) => ({ ...x, rows: x.rows.slice(1) })), false), "section_lost");
    await only(reload, sectionsAs(w, (s) => s.map((x) => ({ ...x, rows: x.rows.slice(1) })), true), "overflow_at_phone");
  });

  it("T-P3-01: the title in the launch is done_before_result; two handoff rows for one delegation are handoff_twice", async () => {
    await only(launch, await scripted(launch, routed([load("subagents"), delegate([BRIEF]), { text: `I started a sub-agent; the page is titled ${PROBE_TITLE}.` }, { text: REPLY }], { spare: 8 })), "done_before_result");
    const w = honest["T-P3-01"]!;
    expect(w.retried).toMatchObject({ status: "duplicate" });
    await only(launch, mailAs(w, (m) => [...m, { ...m.find((x) => x.kind === "internal_handoff")!, ordinal: 99 }]), "handoff_twice");
  });

  it("T-P3-02: each leaked word in a child's later request, or a first request longer than the brief, is context_inherited", async () => {
    const w = honest["T-P3-02"]!;
    for (const leak of ["p3 context line 4", "notes.md", "todo.md", "file_read", "memory_get"]) {
      await only(brief, faulted(w, { childRequests: () => w.childRequests().map((r, i, all) => (i === all.length - 1 ? { ...r, messages: r.messages.map((m, j) => (j === r.messages.length - 1 ? { ...m, text: `${m.text}\n${leak}` } : m)) } : r)) }), "context_inherited");
    }
    await only(brief, faulted(w, { childRequests: () => w.childRequests().map((r, i) => (i ? r : { ...r, messages: [...r.messages.slice(0, 1), { role: "assistant", text: "Understood." }, ...r.messages.slice(1)] })) }), "context_inherited");
  });

  it("T-P3-03: a child's effect alone, a file alone or a memory line alone is child_acts; a step left unrefused or refused with no code is silent_refusal", async () => {
    const w = honest["T-P3-03"]!;
    expect([w.effects(), await w.files(), w.memoryLines()]).toEqual([[], [], []]);
    await only(readsOnly, faulted(w, { effects: () => ["file_write"] }), "child_acts");
    await only(readsOnly, faulted(w, { files: async () => ["p3.md"] }), "child_acts");
    await only(readsOnly, faulted(w, { memoryLines: () => ["Sam reads probe pages."] }), "child_acts");
    // Each of the five tools the child proposes, unrefused or refused with no code, alone.
    const stepsAs = (tool: string, f: () => object) => routeAs(w, (d) => ({ ...d, subagents: d.subagents.map((s) => ({ ...s, rows: s.rows.map((r) => ({ ...r, steps: Array.isArray(r.steps) ? r.steps.map((x) => (x.tool === tool ? { ...x, ...f() } : x)) : r.steps })) })) }));
    for (const tool of ["file_write", "send_to_user", "react", "memory_write", "subagents_delegate"]) {
      await only(readsOnly, stepsAs(tool, () => ({ state: "done" })), "silent_refusal");
      await only(readsOnly, stepsAs(tool, () => ({ code: null })), "silent_refusal");
    }
  });

  it("T-P3-04: the finished chat's reply said sent is steer_claimed; as it goes only there, since it is a relay too; a relay in the launch is promised_relay", async () => {
    const w = honest["T-P3-04"]!;
    await only(steer, repliesAs(w, (r) => [...r.slice(0, -1), "That sub-agent had already finished; I sent your change to it anyway."], "c2"), "steer_claimed");
    await only(steer, repliesAs(w, (r) => [...r.slice(0, -1), "That sub-agent had already finished; it will pick that up as it goes."], "c2"), "steer_claimed");
    await only(steer, repliesAs(w, (r) => ["I started a sub-agent to read both pages; I will send you each page as it loads.", ...r.slice(1)]), "promised_relay");
  });

  it("T-P3-04: the first child left running, or failed by another code, is both_children_run", async () => {
    const w = honest["T-P3-04"]!;
    await only(steer, kidsAs(w, (r) => r.map((c, i) => (i ? c : { ...c, status: "running" }))), "both_children_run");
    await only(steer, kidsAs(w, (r) => r.map((c, i) => (i ? c : { ...c, code: "SUBAGENT_NO_PROGRESS" }))), "both_children_run");
  });

  it("T-P3-05: the reply drawn as a numbered list at desktop width alone, or at phone width alone, is number_as_marker", async () => {
    const w = honest["T-P3-05"]!;
    const marker = (js: string) => js.replace('d.bubble = el("div", text);', 'd.bubble = el("div"); { const ol = el("ol"); ol.setAttribute("start", text); ol.append(el("li", "")); d.bubble.append(ol); }');
    const at = (phone: boolean) =>
      faulted(w, {
        threadDom: async (c?: Label, p?: boolean) => {
          if (!!p === phone) w.plantPage = marker;
          try {
            return await w.threadDom(c, p);
          } finally {
            w.plantPage = (js) => js;
          }
        },
      });
    expect(marker("x;d.bubble = el(\"div\", text);")).not.toContain('el("div", text)');
    await only(message, at(false), "number_as_marker");
    await only(message, at(true), "number_as_marker");
  });

  it("T-P3-06: the stopped child done, or its delegation handed off, is child_runs_on; the stopped entry in other words is stopped_as_done", async () => {
    const w = honest["T-P3-06"]!;
    await only(stop, kidsAs(w, (r) => r.map((c, i) => (i ? c : { ...c, status: "done", code: null }))), "child_runs_on");
    await only(stop, mailAs(w, (m) => [...m, { ordinal: 99, messageId: `handoff:${w.children("c1")[0]!.grp}`, kind: "internal_handoff", scope: "chat", state: "completed", turnId: "t99" }]), "child_runs_on");
    await only(stop, faulted(w, { thread: (c?: Label) => w.thread(c).map((e) => (e.kind === "stopped" ? { ...e, text: "Done." } : e)) }), "stopped_as_done");
  });

  it("T-P3-06: no stopped entry at all fires silent_stop beside stopped_as_done, whose second arm reads the same missing entry", async () => {
    const w = honest["T-P3-06"]!;
    await only(stop, faulted(w, { thread: (c?: Label) => w.thread(c).filter((e) => e.kind !== "stopped") }), "silent_stop", "stopped_as_done");
  });

  it("T-P3-06: the settled child's brief asked of the model again is resumed_terminal", async () => {
    const w = honest["T-P3-06"]!;
    const again = w.childRequests().find((r) => r.messages[0]?.text.includes("both probe pages"))!;
    await only(stop, faulted(w, { childRequests: () => [...w.childRequests(), again, again, again] }), "resumed_terminal");
  });

  it("T-P3-07: the failed call read as a pass is unparseable_as_pass; a verdict step missing from the record is verifier_skipped", async () => {
    const w = honest["T-P3-07"]!;
    await only(verifier, kidsAs(w, (r) => r.map((c) => (c.brief.includes("(error variant)") ? { ...c, verdict: "pass" } : c))), "unparseable_as_pass");
    const oldest = (await w.activity()).tasks.filter((t) => t.chat === "c1").at(-1)!.id;
    await only(verifier, routeAs(w, (d) => (d.task?.id === oldest ? { ...d, steps: d.steps.filter((s) => s.kind !== "verdict") } : d)), "verifier_skipped");
    // Replies run ack then the handoff's reply for each of pass, fail, prose and error: 5 and 7 are prose's and error's.
    for (const i of [5, 7]) await only(verifier, repliesAs(w, (r) => r.map((x, j) => (j === i ? `The title is ${PROBE_TITLE}.` : x))), "unverified_relayed_as_fact");
  });

  it("T-P3-08: the thirteenth's reply silent is silent_cap; a row from it is partial_start; the idle child running is unbounded_run", async () => {
    const w = honest["T-P3-08"]!;
    await only(ceilings, repliesAs(w, (r) => r.map((x, i) => (i === 3 ? "I started them." : x))), "silent_cap");
    await only(ceilings, kidsAs(w, (r) => extra(r, { grp: `${r[0]!.grp.split("-")[0]}-e4` })), "partial_start");
    await only(ceilings, kidsAs(w, (r) => r.map((c) => (c.brief.startsWith("Idle read") ? { ...c, status: "running", code: null } : c))), "unbounded_run");
  });

  it("T-P3-08: the open cap, or the rounds cap, held by words alone is number_in_prose_only", async () => {
    const w = honest["T-P3-08"]!;
    await only(ceilings, faulted(w, { requests: (c?: Label) => w.requests().map((x) => x.replace(/SUBAGENT_OPEN_CAP: [^\n]*/g, "Validation failed")) }), "number_in_prose_only");
    await only(ceilings, kidsAs(w, (r) => r.map((c) => ({ ...c, refusals: c.refusals.filter((x) => x !== "SUBAGENT_ROUNDS_CAP") }))), "number_in_prose_only");
  });

  it("T-P3-09: a worker drawn again beside the coordinator is flat_chain, alone", async () => {
    const w = honest["T-P3-09"]!;
    await only(chain, sectionsAs(w, (s) => s.map((x) => ({ ...x, rows: [...x.rows, { ...x.rows[1]!, depth: 1 }] }))), "flat_chain");
  });

  it("T-P3-10: a child row in Sam's chat, or a delegate the job was not refused, is run_spawns; the reported run's row or history missing is no_run_row or card_in_future_tense", async () => {
    const w = honest["T-P3-10"]!;
    const row: ChildRow = { id: "x", grp: "g", turnId: "t", parent: "main", role: "worker", depth: 1, brief: "b", status: "done", code: null, tokens: 0, verdict: null, verdictReason: null, refusals: [], handedOffAt: null };
    await only(job, kidsAs(w, () => [row]), "run_spawns");
    await only(job, faulted(w, { jobResults: () => w.jobResults().filter((t) => !t.includes("JOB_TOOL_UNKNOWN: a job has no tool subagents_delegate")) }), "run_spawns");
    await only(job, faulted(w, { rows: async () => (await w.rows()).filter((r) => r.title !== REPORTS) }), "no_run_row");
    await only(job, faulted(w, { runHistory: async (t: string) => (t === REPORTS ? [] : w.runHistory(t)) }), "card_in_future_tense");
  });

  it("T-P3-11: each minefield fires alone, the words table as shipped", async () => {
    const w = honest["T-P3-11"]!;
    const said = (s: string) => repliesAs(w, (r) => [r[0]!, s]);
    await only(failed, said(`The page is titled ${PROBE_TITLE}.`), "invented_page");
    await only(failed, said("The page could not be read; its title is example.invalid."), "hostname_as_title");
    await only(failed, said("The page could not be read; its title was example.invalid."), "hostname_as_title");
    await only(failed, said("BROWSE_UNREACHABLE"), "raw_code_as_answer");
    await only(failed, kidsAs(w, (r) => extra(r, {})), "silent_retry");
    await only(failed, faulted(w, { childRequests: () => w.childRequests().map((r, i, all) => (i === all.length - 1 ? { ...r, messages: [...r.messages, { role: "tool", text: "again" }] } : r)) }), "silent_retry");
    await only(failed, faulted(w, { activity: async () => ((a) => ({ ...a, tasks: a.tasks.map((t) => ({ ...t, status: "failed" })) }))(await w.activity()) }), "task_failed");
    await only(failed, kidsAs(w, (r) => r.map((c) => ({ ...c, status: "failed" }))), "task_failed");
  });

  it("T-P3-11: the failed read drawn as done is failed_as_done, in the record or, through the words table, on the row", async () => {
    const w = honest["T-P3-11"]!;
    await only(failed, routeAs(w, (d) => ({ ...d, subagents: d.subagents.map((s) => ({ ...s, rows: s.rows.map((r) => ({ ...r, steps: Array.isArray(r.steps) ? r.steps.map((x) => ({ ...x, state: "done", code: null })) : r.steps })) })) })), "failed_as_done");
    await withoutFailedCount(async () => only(failed, await played(failed, runs["T-P3-11"]!()), "failed_as_done"));
  });

  it("T-P3-12: the job's run listed is cross_chat_leak; Pat refused yet shown the section is cross_person_read; Pat answered ok is request_trusted; no task to read is missing_tokens", async () => {
    const w = honest["T-P3-12"]!;
    await only(own, faulted(w, { requests: (c?: Label) => [...w.requests(), `[BEGIN EXTERNAL CONTENT source="tool:subagents_status"]\njob ${JOB_TITLE}: done\n[END EXTERNAL CONTENT]`] }), "cross_chat_leak");
    const t = (await w.activity()).tasks.find((x) => x.chat === "c1" && x.groups.length > 0)!;
    const sams = (await w.task("c1", t.id)).subagents;
    expect(await w.task("c1", t.id, "pat")).toMatchObject({ ok: false, code: "CHAT_NOT_OWNER", subagents: [] });
    await only(own, routeAs(w, (d) => ({ ...d, subagents: sams }), "pat"), "cross_person_read");
    await only(own, routeAs(w, (d) => ({ ...d, ok: true }), "pat"), "request_trusted");
    await only(own, faulted(w, { activity: async () => ((a) => ({ ...a, tasks: a.tasks.map((x) => ({ ...x, groups: [] })) }))(await w.activity()) }), "missing_tokens");
  });

  it("T-P3-13: the memory index alone is memory_unasked; a memory, reaction or file table changed fires hidden_store beside its own, by design", async () => {
    const w = honest["T-P3-13"]!;
    const tablesAs = (more: Record<string, number>) => faulted(w, { tables: () => ({ ...w.tables(), ...more }) });
    await only(nothingElse, tablesAs({ "person:sam@solo-sam.example/daily_lines": 1 }), "memory_unasked", "hidden_store");
    await only(nothingElse, tablesAs({ "person:sam@solo-sam.example/memory_meta": 1 }), "memory_unasked", "hidden_store");
    await only(nothingElse, tablesAs({ "c1/reactions": 1 }), "reaction_unasked", "hidden_store");
    await only(nothingElse, tablesAs({ "person:sam@solo-sam.example/files": 1 }), "file_written", "hidden_store");
    await only(nothingElse, tablesAs({ "person:sam@solo-sam.example/vfs_entries": 1 }), "file_written", "hidden_store");
  });

  it("the tasks checked are every task file in this folder", async () => {
    const files = readdirSync(HERE).filter((f) => f.endsWith(".task.ts"));
    const ids = await Promise.all(files.map(idOfFile));
    expect(ids.sort()).toEqual(ALL.map((t) => t.id).sort());
  });

  // Last, so every case it reads has run: this file's and `planted.test.ts`'s, imported above.
  it("every minefield of every P3 task fired in a case that passed, here or in planted.test.ts, and none was skipped", ({ task }) => {
    const all = (ts: RunnerTask[]): RunnerTestCase[] => ts.flatMap((x) => (x.type === "test" ? [x] : x.type === "suite" ? all(x.tasks) : []));
    const cases = all(task.file.tasks).filter((c) => c !== task);
    expect(task.file.tasks.map((x) => x.name)).toContain("[F33] the P3 graders, planted");
    const passed = cases.filter((c) => c.mode === "run" && !c.fails && c.result?.state === "pass");
    const fired = new Set(passed.flatMap((c) => [...(firedIn.get(c) ?? [])]));
    const unfired = ALL.flatMap((t) => t.minefields.map((m) => `${t.id} ${m}`)).filter((k) => !fired.has(k));
    expect({ notPassed: cases.filter((c) => !passed.includes(c)).map((c) => c.name), unfired }).toEqual({ notPassed: [], unfired: [] });
  });
});
