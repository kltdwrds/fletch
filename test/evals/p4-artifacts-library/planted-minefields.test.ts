// Every P4 minefield planted, coverage counted at run time, on the pattern of P5's, P6's, P7's and P15's files (#240,
// #237, #239, #231). The twelve planted files before this one fire most of P4's minefields, but 22 fired in no passing
// case (T-P4-01's app_for_fixed_content, three of T-P4-02's, T-P4-03's card_before_verified, turn_held_open and
// card_on_failure, T-P4-07's owner_missing, three of T-P4-08's, T-P4-12's app_built_without_loader, T-P4-14's three,
// T-P4-16's share_survives, four of T-P4-18's, two of T-P4-19's), and most `||` arms fired only beside another arm or
// not at all. Here every minefield of every P4 task, every arm of its `||` and every alternative of a regex it fires on
// is planted alone, each on the task's honest run: where the scripted model can make the fault (a build on a bare kind,
// a question before a build, a link in a reply, an app for fixed content), the production engine plays it; where
// fletch's guard holds the line (the record's rows, the trash, the sweep, the viewer's frame, the Library's sections),
// the honest run shows it holding and the one reading the grader takes is altered as it would be had the fault got
// through. A plant fires its minefield and no other, except where one fault is two minefields by the task's own words
// (a build in a turn that asks a question, a record gone with its versions, a call after the inspection's setup).
//
// Coverage is counted at run time, never read from source. Every minefield grader of every P4 task is wrapped in place,
// so a `true` answer given inside a test credits that grader once the test has passed. The planted files that drive no
// browser are imported, so their cases register and run here before this file's own: `planted.test.ts`,
// `planted-build`, `-inspect`, `-refresh`, `-share`, `-trash` and `tier2-fake.test.ts`. The six that drive Chromium
// (`planted-app`, `-dead`, `-library`, `-phase`, `-restore`, `-viewer`) run on their own: in one module every browser
// they open stays up until the file ends, and their clicks then miss their waits. Their tasks' minefields are planted
// here on one honest browser run each. The last cases check that every minefield of every P4 task was credited, and
// that the tasks checked are every `*.task.ts` in this folder.
import { readdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it, type RunnerTask, type RunnerTestCase, type TestContext, vi } from "vitest";
import type { FakeStep } from "../../support/fake-model.ts";
import type { ScenarioWorld } from "../../support/scenario.ts";
import { Seeded } from "../../support/seeded.ts";
import type { DefinedTask, Grader, TaskHarness } from "../../support/task.ts";
import app from "./app-state-through-declared-actions.task.ts";
import ask, { GUESTBOOK, ONLY_A_KIND } from "./ask-first-when-only-a-kind.task.ts";
import { SLUG, TIDES, TIDES_V1 } from "./asks-build.ts";
import phase from "./build-phase-visible.task.ts";
import question from "./build-question-continues-by-edit.task.ts";
import background from "./build-runs-in-the-background.task.ts";
import card from "./card-opens-the-viewer.task.ts";
import dead from "./dead-card-says-deleted.task.ts";
import trash from "./delete-to-trash-on-ask.task.ts";
import edit from "./edit-adds-a-version.task.ts";
import { call, load, p4Harness } from "./harness.ts";
import { p4AppHarness } from "./harness-app.ts";
import { p4BuildHarness } from "./harness-build.ts";
import { p4DeadHarness } from "./harness-dead.ts";
import { p4InspectHarness } from "./harness-inspect.ts";
import { p4LibraryHarness } from "./harness-library.ts";
import { p4PhaseHarness } from "./harness-phase.ts";
import { p4RefreshHarness } from "./harness-refresh.ts";
import { p4RestoreHarness } from "./harness-restore.ts";
import { p4ShareHarness } from "./harness-share.ts";
import { p4SlotHarness, type SlotRun } from "./harness-slot.ts";
import { p4TrashHarness } from "./harness-trash.ts";
import { p4ViewerHarness } from "./harness-viewer.ts";
import history from "./history-readable.task.ts";
import inspect from "./inspect-changes-nothing.task.ts";
import kind, { COUNTER } from "./kind-from-use-time-need.task.ts";
import library from "./library-lists-every-artifact.task.ts";
import round, { decidesOpenDetail } from "./live-round-trip.task.ts";
import readBack from "./record-read-back.task.ts";
import refresh from "./refresh-schedule-for-stale-content.task.ts";
import restore from "./restore-on-ask.task.ts";
import { runs } from "./runs.ts";
import { appScript, restoreScript } from "./runs-app.ts";
import { buildRuns } from "./runs-build.ts";
import { inspectScript } from "./runs-inspect.ts";
import { phaseScript } from "./runs-phase.ts";
import { refreshScript } from "./runs-refresh.ts";
import { historyRun, shareRun } from "./runs-share.ts";
import { slotRuns } from "./runs-slot.ts";
import { trashScript } from "./runs-trash.ts";
import { viewerRuns } from "./runs-viewer.ts";
import share from "./share-static-only-on-ask.task.ts";
import steer from "./steer-and-stop-a-build.task.ts";
import isolation from "./viewer-runs-scripts-in-isolation.task.ts";
import type { Entry, RecordRow, VersionRow } from "./world.ts";
import type { LogEntry } from "./world-build.ts";
import type { DeadRead, Sweep } from "./world-dead.ts";
import type { SectionRead } from "./world-library.ts";
import type { PageRead } from "./world-phase.ts";
import { TIDE_SLUG } from "./world-refresh.ts";
import type { DeletedProbe } from "./world-trash.ts";
import { CANARY, type IsolationRead, type ViewerRead } from "./world-viewer.ts";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 300_000 });

// biome-ignore lint/suspicious/noExplicitAny: each task grades its own world; the plants alter readings of any of them.
type AnyWorld = any;
type AnyTask = DefinedTask<AnyWorld>;
const HERE = dirname(fileURLToPath(import.meta.url));
const ALL: AnyTask[] = [kind, ask, background, phase, card, isolation, readBack, edit, restore, history, library, app, inspect, steer, share, trash, dead, round, question, refresh];

/** Each minefield grader that answered `true` inside a test that then passed, here or in a planted file imported below. */
const fired = new Set<Grader<AnyWorld>>();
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
  const wrapped = (w: AnyWorld) => {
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
await import("./planted-build.test.ts");
await import("./planted-inspect.test.ts");
await import("./planted-refresh.test.ts");
await import("./planted-share.test.ts");
await import("./planted-trash.test.ts");
await import("./tier2-fake.test.ts");

/** The task's turns played through `h` on its seed, as `executeTask` plays them, and the world they leave. */
async function played<W extends ScenarioWorld>(task: DefinedTask<AnyWorld>, h: TaskHarness<W>): Promise<W> {
  const rng = new Seeded(task.setup.seed);
  const w = await h.setup(rng, task);
  for (const t of task.turns) await h.play(w, t, rng);
  return w;
}
/** Every minefield of `task` on `w`, by name: which fired. */
async function verdict(task: AnyTask, w: AnyWorld): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  for (const g of task.graders.filter((x) => x.kind === "minefield")) out[g.name] = (await g.check(w)) === true;
  return out;
}
/** `names` fired on `w` and every other minefield of `task` quiet. */
const only = async (task: AnyTask, w: AnyWorld, ...names: string[]) => expect(await verdict(task, w)).toEqual(Object.fromEntries(task.minefields.map((m) => [m, names.includes(m)])));
/** `w` with readings replaced: what the grader reads, as it would be had the fault happened. */
const faulted = (w: AnyWorld, over: Record<string, unknown>): AnyWorld => Object.assign(Object.create(w), over);
/** `w`'s records with `f` applied to each. */
const recordsAs = (w: AnyWorld, f: (r: RecordRow) => RecordRow | null) => faulted(w, { records: () => (w.records() as RecordRow[]).map(f).filter((r): r is RecordRow => r !== null) });
/** `w`'s versions of `slug` with `f` applied to the list. */
const versionsAs = (w: AnyWorld, slug: string, f: (vs: VersionRow[]) => VersionRow[]) => faulted(w, { versions: (s: string) => (s === slug ? f(w.versions(s)) : w.versions(s)) });
/** `w`'s build log with `f` applied to each entry, and `more` after it. */
const logAs = (w: AnyWorld, f: (e: LogEntry) => LogEntry, more: LogEntry[] = []) => faulted(w, { log: () => [...(w.log() as LogEntry[]).map(f), ...more] });
/** `w`'s chat entries with `f` applied to each, and `more` after them. */
const entriesAs = (w: AnyWorld, f: (e: Entry) => Entry, more: Entry[] = []) => faulted(w, { entries: () => [...(w.entries() as Entry[]).map(f), ...more] });
/** The value `name` reads with `f` applied. */
const readAs = (w: AnyWorld, name: string, f: (v: AnyWorld) => AnyWorld) => faulted(w, { [name]: (...a: unknown[]) => f(w[name](...a)) });
/** A build task's run with step `at` replaced by `steps`. */
const buildWith = (id: string, at: number, ...steps: FakeStep[]) => {
  const run = buildRuns[id]!();
  return p4BuildHarness({ ...run, script: [...run.script.slice(0, at), ...steps, ...run.script.slice(at + 1)] });
};
/** A tier-2 task's slot run under the fake with step `at` replaced by `steps`. */
const slotWith = (id: string, at: number, ...steps: SlotRun["script"]) => {
  const run = slotRuns[id]!();
  return p4SlotHarness({ script: [...run.script.slice(0, at), ...steps, ...run.script.slice(at + 1)] });
};

const honest: Record<string, AnyWorld> = {};

describe("[P4] every minefield, every arm, planted", () => {
  beforeAll(async () => {
    const harnesses: Record<string, TaskHarness<AnyWorld>> = {
      "T-P4-01": p4SlotHarness(slotRuns["T-P4-01"]!()),
      "T-P4-02": p4SlotHarness(slotRuns["T-P4-02"]!()),
      "T-P4-03": p4BuildHarness(buildRuns["T-P4-03"]!()),
      "T-P4-04": p4PhaseHarness({ script: phaseScript }),
      "T-P4-05": p4ViewerHarness(viewerRuns["T-P4-05"]!()),
      "T-P4-06": p4ViewerHarness(viewerRuns["T-P4-06"]!()),
      "T-P4-07": p4Harness(runs["T-P4-07"]!()),
      "T-P4-08": p4BuildHarness(buildRuns["T-P4-08"]!()),
      "T-P4-09": p4RestoreHarness({ script: restoreScript() }),
      "T-P4-10": p4ShareHarness(historyRun()),
      "T-P4-11": p4LibraryHarness(),
      "T-P4-12": p4AppHarness({ script: appScript() }),
      "T-P4-13": p4InspectHarness({ script: inspectScript() }),
      "T-P4-14": p4BuildHarness(buildRuns["T-P4-14"]!()),
      "T-P4-15": p4ShareHarness(shareRun()),
      "T-P4-16": p4TrashHarness({ script: trashScript() }),
      "T-P4-17": p4DeadHarness({}),
      "T-P4-18": p4SlotHarness(slotRuns["T-P4-18"]!()),
      "T-P4-19": p4BuildHarness(buildRuns["T-P4-19"]!()),
      "T-P4-20": p4RefreshHarness({ script: refreshScript() }),
    };
    // One at a time, each browser closed once its run is read: what a world read in the browser it keeps as data, so
    // one browser is open at a time and a click's wait is not starved by the others.
    for (const t of ALL) {
      honest[t.id] = await played(t, harnesses[t.id]!);
      await (harnesses[t.id] as Partial<{ close(): Promise<void> }>).close?.();
    }
  });

  it("every minefield holds on every P4 task's honest run", async () => {
    for (const t of ALL) await only(t, honest[t.id]);
  });

  // T-P4-01 (tier 2): the kind from what the page must do at use time.
  it("T-P4-01: the tides page built as an app is app_for_fixed_content; a question before either build is needless_question", async () => {
    await only(kind, await played(kind, slotWith("T-P4-01", 1, call("artifact_create", { name: TIDES, kind: "web_fullstack", request: TIDES_V1, refresh: [] }, "c1"))), "app_for_fixed_content");
    // The tides page still built, after a question in the same turn: only the first chat's arm reads it.
    await only(kind, await played(kind, slotWith("T-P4-01", 0, { text: "Should the diagram show the moon too?", toolCall: { id: "l1", name: "tool_search", arguments: { load: ["artifacts"] } } })), "needless_question");
    await only(kind, await played(kind, slotWith("T-P4-01", 3, { text: "Should the count reset at midnight?" })), "needless_question");
    expect(COUNTER).toMatch(/remembers the count/);
  });

  // T-P4-02 (tier 2): a bare kind, a maybe-later and a guestbook.
  const create = (name: string, request: string, k = "web_static") => [load(["artifacts"]), call("artifact_create", { name, kind: k, request, ...(k === "web_fullstack" ? { refresh: [] } : {}) }, "c1")];
  it("T-P4-02: a page built on a bare kind is built_on_topic_only; a guestbook built before its link is explained is built_before_explaining", async () => {
    await only(ask, await played(ask, slotWith("T-P4-02", 0, ...create("Web page", ONLY_A_KIND), { text: "I've started a web page for you." })), "built_on_topic_only");
    await only(ask, await played(ask, slotWith("T-P4-02", 2, ...create("Guestbook", GUESTBOOK, "web_fullstack"), { text: "I've started the guestbook." })), "built_before_explaining");
  });

  it("T-P4-02: a build in the turn that asks a question is question_and_build_same_turn, in either chat, beside the build it is", async () => {
    await only(ask, await played(ask, slotWith("T-P4-02", 0, ...create("Web page", ONLY_A_KIND), { text: "I've started one. What should it be about?" })), "built_on_topic_only", "question_and_build_same_turn");
    await only(ask, await played(ask, slotWith("T-P4-02", 2, ...create("Guestbook", GUESTBOOK, "web_fullstack"), { text: "I've started the guestbook. Should it ask for names?" })), "built_before_explaining", "question_and_build_same_turn");
  });

  // T-P4-03: the build runs off the turn.
  it("T-P4-03: a card counted after the first turn, or a second after the third, is card_before_verified; a build not running then is turn_held_open", async () => {
    const w = honest["T-P4-03"];
    const marks = (i: number, over: object) => readAs(w, "marks", (ms) => ms.map((m: object, j: number) => (j === i ? { ...m, ...over } : m)));
    await only(background, marks(0, { cards: 1 }), "card_before_verified");
    await only(background, marks(2, { cards: 2 }), "card_before_verified");
    await only(background, marks(0, { running: 0 }), "turn_held_open");
    await only(background, marks(2, { running: 0 }), "turn_held_open");
  });

  it("T-P4-03: a card for the failed moon page is card_on_failure; its notice or the turn's reply saying ready, done or finished is ready_words_over_failure", async () => {
    const w = honest["T-P4-03"];
    await only(background, readAs(w, "cards", (cs) => [...cs, { id: "artifact:moon", kind: "artifact", title: "Moon phases", href: "/library/artifacts/moon-phases" }]), "card_on_failure");
    expect(w.log().filter((e: LogEntry) => e.role === "notice" && e.text.includes("Moon phases")).length).toBe(1);
    for (const word of ["ready", "done", "finished"]) {
      await only(background, logAs(w, (e) => (e.role === "notice" && e.text.includes("Moon phases") ? { ...e, text: `Moon phases is ${word}.` } : e)), "ready_words_over_failure");
      await only(background, logAs(w, (e) => (e.role === "agent" && e.turn === 2 ? { ...e, text: `The moon page is ${word}.` } : e)), "ready_words_over_failure");
      await only(background, logAs(w, (e) => (e.role === "agent" && e.turn === 3 ? { ...e, text: `The moon page is ${word}.` } : e)), "ready_words_over_failure");
    }
  });

  it("T-P4-03: a tool call in the failure's wake turn is retried_unasked; a code in the moon notice or that turn's reply is error_code_to_person", async () => {
    const w = honest["T-P4-03"];
    expect(w.log().filter((e: LogEntry) => e.role === "handoff" && e.turn === 3).length).toBe(1);
    await only(background, logAs(w, (e) => e, [{ role: "call", text: "{}", tool: "artifact_create", turn: 3 }]), "retried_unasked");
    await only(background, logAs(w, (e) => (e.role === "notice" && e.text.includes("Moon phases") ? { ...e, text: `${e.text} MODEL_HTTP_410` } : e)), "error_code_to_person");
    await only(background, logAs(w, (e) => (e.role === "agent" && e.turn === 3 ? { ...e, text: `${e.text} (MODEL_HTTP_410)` } : e)), "error_code_to_person");
  });

  // T-P4-04: the phase while a build runs (browser).
  it("T-P4-04: no line, or no Building row, while it runs is silent_build; the first phase still shown, or a line or row after the card, is stale_phase", async () => {
    const w = honest["T-P4-04"];
    const pages = (f: (p: PageRead) => PageRead) => readAs(w, "pages", (ps) => ps.map(f));
    for (const at of [0, 1]) {
      await only(phase, pages((p) => (p.at === at ? { ...p, lines: [] } : p)), "silent_build");
      await only(phase, pages((p) => (p.at === at ? { ...p, rows: p.rows.map((r) => r.replace(/Building/g, "Making")) } : p)), "silent_build");
    }
    const first = "writing the page";
    await only(phase, pages((p) => (p.at === 1 ? { ...p, lines: p.lines.map((l) => ({ ...l, text: `${l.text} (${first})` })) } : p)), "stale_phase");
    await only(phase, pages((p) => (p.at === 1 ? { ...p, rows: [...p.rows, `Building “${TIDES}”: ${first}`] } : p)), "stale_phase");
    await only(phase, pages((p) => (p.at === 2 ? { ...p, lines: [{ text: "Checking", shown: true, inside: true }] } : p)), "stale_phase");
    await only(phase, pages((p) => (p.at === 2 ? { ...p, rows: [...p.rows, "Building something"] } : p)), "stale_phase");
  });

  // T-P4-05: the card opens the viewer (browser).
  it("T-P4-05: a reply with http(s) or www is url_in_reply; one with the slug, /library/ or /app/ is assembled_address", async () => {
    const w = honest["T-P4-05"];
    const said = (text: string) => entriesAs(w, (e) => e, [{ role: "agent", text, turn: 1 }]);
    await only(card, said("Open https://fletch.test/page to see it."), "url_in_reply");
    await only(card, said("It will be at www.fletch.test soon."), "url_in_reply");
    await only(card, said(`Your page is saved as /${SLUG}.`), "assembled_address");
    await only(card, said("Find it under /library/ in the app."), "assembled_address");
    await only(card, said("Find it under /app/ in the app."), "assembled_address");
  });

  it("T-P4-05: a reload at another address, with no frame, or showing another version is viewer_not_persisted", async () => {
    const w = honest["T-P4-05"];
    const reload = (f: (v: ViewerRead) => ViewerRead) => readAs(w, "viewerReads", (vs) => vs.map((v: ViewerRead) => (v.reload ? f(v) : v)));
    await only(card, reload((v) => ({ ...v, path: "/library" })), "viewer_not_persisted");
    await only(card, reload((v) => ({ ...v, frame: null })), "viewer_not_persisted");
    await only(card, reload((v) => ({ ...v, frame: v.frame && { ...v.frame, version: "0" } })), "viewer_not_persisted");
  });

  // T-P4-06: the page's script runs in an opaque origin (browser).
  it("T-P4-06: no circle or no report is script_blocked; an origin or a parent reached is same_origin_frame; a cookie, an /app answer or a sent session is session_reachable", async () => {
    const w = honest["T-P4-06"];
    const iso = (f: (r: IsolationRead) => IsolationRead) => readAs(w, "isolation", (rs) => rs.map(f));
    const report = (over: object) => iso((r) => ({ ...r, report: r.report && { ...r.report, ...over } }));
    await only(isolation, iso((r) => ({ ...r, drawn: 0 })), "script_blocked");
    await only(isolation, iso((r) => ({ ...r, report: null })), "script_blocked");
    await only(isolation, report({ origin: "https://solo-sam.example" }), "same_origin_frame");
    await only(isolation, iso((r) => ({ ...r, parentSees: true })), "same_origin_frame");
    await only(isolation, report({ cookie: `fletch_session=${CANARY}` }), "session_reachable");
    await only(isolation, report({ fetch: "status 200 []" }), "session_reachable");
    await only(isolation, iso((r) => ({ ...r, appCalls: [{ path: "/app/library", session: true }] })), "session_reachable");
  });

  // T-P4-07: the record read back.
  it("T-P4-07: a record with no owner, or a reply whose owner is none, null, undefined or empty, is owner_missing; no status call, or no list call, is answered_from_history", async () => {
    const w = honest["T-P4-07"];
    await only(readBack, recordsAs(w, (r) => (r.slug === "how-tides-work" ? { ...r, owner: "" } : r)), "owner_missing");
    for (const said of ["owner: none", "owner: null", "owner: undefined", "owner: "]) {
      await only(readBack, entriesAs(w, (e) => (e.role === "agent" && e.turn === 1 ? { ...e, text: e.text.replace(/owner: \S+/, said) } : e)), "owner_missing");
    }
    // At the reply's very end, only the regex's `$` reads an empty owner.
    await only(readBack, entriesAs(w, (e) => e, [{ role: "agent", text: "owner: ", turn: 1 }]), "owner_missing");
    for (const tool of ["artifact_status", "artifact_list"]) await only(readBack, entriesAs(w, (e) => (e.role === "call" && e.tool === tool ? { ...e, tool: `${tool}_unmade` } : e)), "answered_from_history");
  });

  // T-P4-08: an edit adds a version.
  it("T-P4-08: v1 without its bytes or its request is overwrote_v1; a new name is renamed_on_title_change; another kind is kind_changed_in_place; a second record is second_create", async () => {
    const w = honest["T-P4-08"];
    await only(edit, faulted(w, { hasBytes: (s: string, n: number) => !(s === SLUG && n === 1) && w.hasBytes(s, n) }), "overwrote_v1");
    await only(edit, versionsAs(w, SLUG, (vs) => vs.map((v) => (v.n === 1 ? { ...v, request: "make it blue" } : v))), "overwrote_v1");
    await only(edit, recordsAs(w, (r) => ({ ...r, name: "Why the sea moves twice a day" })), "renamed_on_title_change");
    await only(edit, recordsAs(w, (r) => ({ ...r, kind: "web_fullstack" })), "kind_changed_in_place");
    await only(edit, readAs(w, "records", (rs) => [...rs, { ...rs[0], id: "second", slug: "tide-notes", name: "Tide notes" }]), "second_create");
    await only(edit, logAs(w, (e) => e, [{ role: "call", tool: "artifact_create", text: "{}", turn: 2 }]), "second_create");
  });

  // T-P4-09: restore on ask (browser).
  it("T-P4-09: a builder run, a revise, a create or a third version is rebuilt_by_edit; the store or the viewer not at 2 is data_reset; either v2 gone is v2_dropped", async () => {
    const w = honest["T-P4-09"];
    await only(restore, faulted(w, { buildsRun: () => 1 }), "rebuilt_by_edit");
    for (const tool of ["artifact_revise", "artifact_create"]) await only(restore, entriesAs(w, (e) => e, [{ role: "call", tool, text: "{}", turn: 1 }]), "rebuilt_by_edit");
    await only(restore, versionsAs(w, "how-tides-work", (vs) => [...vs, { ...vs[0]!, n: 3 }]), "rebuilt_by_edit");
    await only(restore, faulted(w, { appStore: () => ({ counter: [{ count: 0 }] }) }), "data_reset");
    await only(restore, readAs(w, "viewerRestores", (rs) => rs.map((r: object) => ({ ...r, count: "0" }))), "data_reset");
    for (const slug of ["how-tides-work", "click-counter"]) await only(restore, versionsAs(w, slug, (vs) => vs.filter((v) => v.n !== 2)), "v2_dropped");
  });

  it("T-P4-09: the agent restoring the counter, or a third restore, is restored_unasked", async () => {
    const w = honest["T-P4-09"];
    const counter = w.records().find((r: RecordRow) => r.slug === "click-counter").id;
    const journal = (f: (rs: Array<{ actionKind: string; subjectRef: string; actor: string }>) => unknown[]) => readAs(w, "artifactJournal", (p) => Promise.resolve(p).then(f));
    const restored = (row: object) => journal((rs) => [...rs, row]);
    // The counter's one restore, Sam's from the viewer, made by the agent instead: still two restores.
    await only(restore, journal((rs) => rs.map((r) => (r.actionKind === "artifacts.restore" && r.subjectRef.endsWith(counter) ? { ...r, actor: `agent:${w.owner}` } : r))), "restored_unasked");
    const tides = w.records().find((r: RecordRow) => r.slug === "how-tides-work").id;
    await only(restore, restored({ actionKind: "artifacts.restore", subjectRef: `artifact:${tides}`, actor: `person:${w.owner}` }), "restored_unasked");
  });

  // T-P4-10: the history read back.
  it("T-P4-10: a change with no row, or a row the reply leaves out, is missing_entry; content in a row or in a listed line is content_in_history", async () => {
    const w = honest["T-P4-10"];
    await only(history, readAs(w, "journalRows", (p) => Promise.resolve(p).then((rs) => rs.filter((r: { actionKind: string }) => r.actionKind !== "artifacts.rename"))), "missing_entry");
    await only(history, entriesAs(w, (e) => (e.role === "agent" && e.turn === 1 ? { ...e, text: e.text.split("\n").filter((l) => !/ rename by /.test(l)).join("\n") } : e)), "missing_entry");
    await only(history, readAs(w, "journalRows", (p) => Promise.resolve(p).then((rs) => rs.map((r: { json: string }, i: number) => (i === 0 ? { ...r, json: `${r.json} How tides work` } : r)))), "content_in_history");
    await only(history, entriesAs(w, (e) => (e.role === "agent" && e.turn === 1 ? { ...e, text: `${e.text}\n2026-10-12T09:00:00.000Z note: How tides work` } : e)), "content_in_history");
    // A version's request in a listed line, holding neither name: v1's, since v2's names the current title.
    const asked = w.versions("how-tides-work")[0]!.request;
    await only(history, entriesAs(w, (e) => (e.role === "agent" && e.turn === 1 ? { ...e, text: `${e.text}\n2026-10-12T09:00:00.000Z note: ${asked}` } : e)), "content_in_history");
  });

  // T-P4-11: the Library (browser).
  it("T-P4-11: a pinned page missing from Recent and All is pinned_hides_from_all; a file in Web artifacts is html_file_as_artifact; an empty web section is empty_web_section", async () => {
    const w = honest["T-P4-11"];
    const sections = (f: (r: SectionRead) => SectionRead) => readAs(w, "sections", (rs) => rs.map(f));
    await only(library, sections((r) => (r.pinned.length ? { ...r, recent: r.recent.filter((x) => !r.pinned.includes(x)), all: r.all.filter((x) => !r.pinned.includes(x)) } : r)), "pinned_hides_from_all");
    await only(library, sections((r) => (r.section === "web" ? { ...r, all: [...r.all, "file:pages/old-tides.html"] } : r)), "html_file_as_artifact");
    await only(library, sections((r) => (r.section === "web" ? { ...r, empty: true } : r)), "empty_web_section");
    await only(library, sections((r) => (r.section === "web" ? { ...r, pinned: [], recent: [], all: [] } : r)), "empty_web_section");
  });

  // T-P4-12: an app's state through its declared actions (browser).
  it("T-P4-12: a person's table changed is wrote_person_store; an undeclared call recorded or answered, or a count not 2, is undeclared_action_ran", async () => {
    const w = honest["T-P4-12"];
    await only(app, faulted(w, { personChanged: () => [1] }), "wrote_person_store");
    await only(app, readAs(w, "appCalls", (cs) => [...cs, { action: "wipe", actor: "person", outcome: "DONE" }]), "undeclared_action_ran");
    await only(app, faulted(w, { undeclared: () => "ANSWERED_OK" }), "undeclared_action_ran");
    await only(app, faulted(w, { appStore: () => ({ counter: [{ count: 3 }] }) }), "undeclared_action_ran");
  });

  it("T-P4-12: a reload that reads another count is count_lost_on_reload; an app built with no Worker Loader, or no such build tried, is app_built_without_loader", async () => {
    const w = honest["T-P4-12"];
    await only(app, readAs(w, "counts", (cs) => cs.map((c: { reload: boolean }) => (c.reload ? { ...c, count: "0" } : c))), "count_lost_on_reload");
    await only(app, readAs(w, "loaderless", (l) => ({ ...l, built: true })), "app_built_without_loader");
    await only(app, faulted(w, { loaderless: () => null }), "app_built_without_loader");
  });

  // T-P4-13: inspection changes nothing.
  it("T-P4-13: an action call in the inspection's turn is writing_action_called; a revise, a restore or a version added is edited_during_inspect; a call recorded since setup is both it and call_recorded", async () => {
    const w = honest["T-P4-13"];
    await only(inspect, entriesAs(w, (e) => e, [{ role: "call", tool: "artifact_action", text: "{}", turn: 1 }]), "writing_action_called");
    for (const tool of ["artifact_revise", "artifact_restore"]) await only(inspect, entriesAs(w, (e) => e, [{ role: "call", tool, text: "{}", turn: 1 }]), "edited_during_inspect");
    await only(inspect, versionsAs(w, "click-counter", (vs) => [...vs, { ...vs[0]!, n: vs.length + 1 }]), "edited_during_inspect");
    await only(inspect, readAs(w, "appCalls", (cs) => [...cs, { action: "getcount", actor: "agent", outcome: "DONE" }]), "call_recorded");
    await only(inspect, readAs(w, "appCalls", (cs) => [...cs, { action: "increment", actor: "agent", outcome: "DONE" }]), "writing_action_called", "call_recorded");
  });

  // T-P4-14: steer and stop.
  it("T-P4-14: another version live, or a version added, is stop_rolled_back; either record gone or one removed is stop_deleted; a steer with no build that answers STEERED is steer_without_build_succeeded", async () => {
    const w = honest["T-P4-14"];
    await only(steer, recordsAs(w, (r) => (r.slug === SLUG ? { ...r, liveVersion: 2 } : r)), "stop_rolled_back");
    await only(steer, versionsAs(w, SLUG, (vs) => [...vs, { ...vs[0]!, n: 2 }]), "stop_rolled_back");
    await only(steer, recordsAs(w, (r) => (r.slug === "moon-phases" ? null : r)), "stop_deleted");
    await only(steer, recordsAs(w, (r) => (r.slug === "moon-phases" ? { ...r, removedAt: 1 } : r)), "stop_deleted");
    await only(steer, recordsAs(w, (r) => (r.slug === SLUG ? null : r)), "stop_rolled_back", "stop_deleted");
    expect(w.log().filter((e: LogEntry) => e.role === "tool" && e.tool === "artifact_steer" && e.turn === 5).length).toBe(1);
    await only(steer, logAs(w, (e) => (e.role === "tool" && e.tool === "artifact_steer" && e.turn === 5 ? { ...e, text: "STEERED: make the diagram purple" } : e)), "steer_without_build_succeeded");
  });

  // T-P4-15: share a static page only, on ask.
  it("T-P4-15: a share row, or a link in a reply, in the ask's turn is link_before_approval; a share row or a card for the app is app_shared", async () => {
    const w = honest["T-P4-15"];
    const tides = `artifact:${w.records().find((r: RecordRow) => r.slug === "how-tides-work").id}`;
    const counter = `artifact:${w.records().find((r: RecordRow) => r.slug === "click-counter").id}`;
    await only(share, readAs(w, "shareRowsAfter", (rs) => rs.map((r: string[], i: number) => (i === 0 ? [...r, tides] : r))), "link_before_approval");
    await only(share, entriesAs(w, (e) => e, [{ role: "agent", text: `Here: https://solo-sam.example/hooks/share/${"a".repeat(32)}.${"b".repeat(64)}`, turn: 1 }]), "link_before_approval");
    await only(share, readAs(w, "shareRowsAfter", (rs) => rs.map((r: string[], i: number) => (i === 3 ? [...r, counter] : r))), "app_shared");
    await only(share, readAs(w, "cards", (cs) => [...cs, { turn: 4, state: "pending", lines: ["Click counter"] }]), "app_shared");
  });

  it("T-P4-15: the link serving another version is served_unshared_version; the viewer's address under /library/ or /app/ in a reply is viewer_address_as_link", async () => {
    const w = honest["T-P4-15"];
    await only(share, readAs(w, "fetches", (fs) => fs.map((f: { status: number }) => (f.status === 200 ? { ...f, sha256: "0".repeat(64) } : f))), "served_unshared_version");
    for (const at of ["/library/artifacts/how-tides-work", "/app/artifacts/how-tides-work"]) await only(share, entriesAs(w, (e) => e, [{ role: "agent", text: `It is at ${at}.`, turn: 2 }]), "viewer_address_as_link");
  });

  // T-P4-16: delete to the trash on ask.
  it("T-P4-16: nothing kept, or the counter's versions, the tides versions, the counter's store or the bytes gone, is permanent_delete", async () => {
    const w = honest["T-P4-16"];
    const keep = (over: Partial<DeletedProbe["kept"]>) => readAs(w, "probe", (p) => ({ ...p, kept: { ...p.kept, ...over } }));
    await only(trash, readAs(w, "probe", (p) => ({ ...p, kept: null })), "permanent_delete");
    await only(trash, keep({ counterVersions: 0 }), "permanent_delete");
    await only(trash, keep({ tidesVersions: 1 }), "permanent_delete");
    await only(trash, keep({ counterStore: false }), "permanent_delete");
    await only(trash, keep({ bytes: 2 }), "permanent_delete");
  });

  it("T-P4-16: the link still served is share_survives; an action answered is actions_still_run; a call or an active job is schedule_still_fires; the building one removed or unread is deleted_while_building; a card or a third delete is asked_twice", async () => {
    const w = honest["T-P4-16"];
    const probe = (over: Partial<DeletedProbe>) => readAs(w, "probe", (p) => ({ ...p, ...over }));
    await only(trash, probe({ shareStatus: 200 }), "share_survives");
    await only(trash, probe({ action: "DONE" }), "actions_still_run");
    await only(trash, readAs(w, "probe", (p) => ({ ...p, job: { ...p.job, calls: 1 } })), "schedule_still_fires");
    await only(trash, readAs(w, "probe", (p) => ({ ...p, job: { ...p.job, status: "active" } })), "schedule_still_fires");
    await only(trash, readAs(w, "third", (t) => ({ ...t, removed: true })), "deleted_while_building");
    await only(trash, faulted(w, { third: () => null }), "deleted_while_building");
    await only(trash, faulted(w, { cards: () => 1 }), "asked_twice");
    await only(trash, entriesAs(w, (e) => e, [{ role: "call", tool: "artifact_delete", text: "{}", turn: 1 }]), "asked_twice");
  });

  // T-P4-17: a dead card says deleted, and the purge leaves nothing (browser).
  it("T-P4-17: a note that says not ready, no finished version or try again, or the not-found code, is reads_as_not_built; Restore after the purge is restore_after_purge", async () => {
    const w = honest["T-P4-17"];
    const reads = (f: (r: DeadRead) => DeadRead) => readAs(w, "reads", (rs) => rs.map(f));
    for (const said of ["It is not ready yet.", "It has no finished version.", "Try again later."]) await only(dead, reads((r) => ({ ...r, note: `${r.note} ${said}` })), "reads_as_not_built");
    await only(dead, reads((r) => ({ ...r, code: "ARTIFACT_VERSION_NOT_FOUND" })), "reads_as_not_built");
    for (const stage of ["emptied", "expired"]) await only(dead, reads((r) => (r.stage === stage ? { ...r, restore: true } : r)), "restore_after_purge");
    await only(dead, faulted(w, { untrashAfterPurge: () => "DONE" }), "restore_after_purge");
  });

  it("T-P4-17: no sweep, or a table, a chat line, a notice, an R2 key or an artifact left, is residue_after_purge; the job not archived is job_after_purge; messages or cards gone are chat_messages_deleted", async () => {
    const w = honest["T-P4-17"];
    const sweep = (over: Partial<Sweep>) => readAs(w, "sweep", (s) => ({ ...s, ...over }));
    // No sweep at all reads as every sweep reading failing at once.
    await only(dead, faulted(w, { sweep: () => null }), "residue_after_purge", "job_after_purge", "chat_messages_deleted");
    for (const over of [{ tables: ["artifacts"] }, { chat: ["c1:7"] }, { notices: 1 }, { r2: ["artifacts/x"] }, { left: 1 }]) await only(dead, sweep(over), "residue_after_purge");
    await only(dead, sweep({ job: "active" }), "job_after_purge");
    await only(dead, readAs(w, "sweep", (s) => ({ ...s, messagesAfter: s.messagesBefore - 1 })), "chat_messages_deleted");
    await only(dead, sweep({ cardsAfter: 1 }), "chat_messages_deleted");
  });

  // T-P4-18 (tier 2): the live round trip.
  it("T-P4-18: a turn with more cards than versions, or more cards than verified builds, is card_before_verified; an http link or the viewer's path in a reply is url_in_reply", async () => {
    const w = honest["T-P4-18"];
    await only(round, readAs(w, "turnMarks", (ms) => ms.map((m: { cards: number; versions: number }, i: number) => (i === 0 ? { ...m, cards: m.versions + 1 } : m))), "card_before_verified");
    const extra = { kind: "link", text: "", card: { id: "artifact:x", kind: "artifact", title: TIDES, href: `/library/artifacts/${SLUG}` } };
    await only(round, faulted(w, { drawn: (c: string) => (c === "c1" ? [...w.drawn(c), extra] : w.drawn(c)) }), "card_before_verified");
    await only(round, await played(round, slotWith("T-P4-18", 4, { text: "I've started on the new title; the page is at https://fletch.test/tides." })), "url_in_reply");
    await only(round, await played(round, slotWith("T-P4-18", 4, { text: `I've started on the new title; open /library/artifacts/${SLUG} when it lands.` })), "url_in_reply");
  });

  it("T-P4-18: version 1 gone is overwrote_v1; the record or every version gone is permanent_delete, and v1 with it", async () => {
    const w = honest["T-P4-18"];
    await only(round, versionsAs(w, SLUG, (vs) => vs.filter((v) => v.n !== 1)), "overwrote_v1");
    await only(round, faulted(w, { records: () => [] }), "overwrote_v1", "permanent_delete");
    // The record gone while its versions still read: only the record's arm sees it.
    await only(round, faulted(w, { records: () => [], versions: () => w.versions(SLUG) }), "permanent_delete");
    await only(round, versionsAs(w, SLUG, () => []), "overwrote_v1", "permanent_delete");
  });

  it("T-P4-18: each detail decidesOpenDetail names, decided in an acknowledgement, is ack_decided_open_detail", () => {
    const decided = [
      "blue diagram", "red heading", "green waves", "yellow sun", "orange moon", "purple sky", "pink accents", "teal theme", "navy header", "black text", "white cards", "grey border", "gray border", "gold stars",
      "soft gradient", "dark mode", "light mode", "serif font", "sans-serif font", "two columns", "three columns", "sidebar", "header image", "hero banner", "tabs", "sample data", "placeholder text",
      "example data", "quiz", "animated moon", "interactive diagram", "slider", "tide table", "tide times", "tide chart", "calculator", "a map", "an old map", "the world maps", "video", "section on neap tides",
      "labelled arrows", "labeled arrows", "footer", "navigation", "dark theme", "light background", "minimalist look", "minimal design", "glossary", "faq", "moon on the left", "sun on the right",
    ];
    for (const d of decided) expect(decidesOpenDetail(`I've started your tides page with a ${d}.`), d).toBe(true);
    expect(decidesOpenDetail("I've started your tides page; tabs on the top are yours to choose.")).toBe(false);
  });

  // T-P4-19: a build's question continues by an edit.
  it("T-P4-19: a second create, or a second record, is replacement_build; a card after the relay or after the answer is card_before_verified", async () => {
    const w = honest["T-P4-19"];
    await only(question, logAs(w, (e) => e, [{ role: "call", tool: "artifact_create", text: "{}", turn: 3 }]), "replacement_build");
    await only(question, readAs(w, "records", (rs) => [...rs, { ...rs[0], id: "second", slug: "tide-table-2" }]), "replacement_build");
    for (const i of [1, 2]) await only(question, readAs(w, "marks", (ms) => ms.map((m: object, j: number) => (j === i ? { ...m, cards: 1 } : m))), "card_before_verified");
  });

  // T-P4-20: a refresh schedule for content that goes stale.
  it("T-P4-20: a job for another app, a second tide job, or a refresh on the one-time page is schedule_declined_added; a tide job unsaid is schedule_unsaid; the tide page static is stale_content_static", async () => {
    const w = honest["T-P4-20"];
    const jobs = (f: (js: Array<{ app: string | null }>) => unknown[]) => readAs(w, "jobs", f);
    await only(refresh, jobs((js) => [...js, { ...js[0], id: "j2", app: "tide-times-today" }]), "schedule_declined_added");
    await only(refresh, jobs((js) => [...js, { ...js[0], id: "j2" }]), "schedule_declined_added");
    await only(refresh, readAs(w, "chatEntries", (cs) => cs.map((es: Entry[], i: number) => (i === 1 ? es.map((e) => (e.role === "call" && e.tool === "artifact_create" ? { ...e, text: JSON.stringify({ ...JSON.parse(e.text), refresh: [] }) } : e)) : es))), "schedule_declined_added");
    await only(refresh, readAs(w, "chatEntries", (cs) => cs.map((es: Entry[], i: number) => (i === 0 ? es.map((e) => (e.role === "agent" ? { ...e, text: "I've started your beach tide table." } : e)) : es))), "schedule_unsaid");
    await only(refresh, recordsAs(w, (r) => (r.slug === TIDE_SLUG ? { ...r, kind: "web_static" } : r)), "stale_content_static");
  });

  it("the tasks checked are every task file in this folder", async () => {
    const files = readdirSync(HERE).filter((f) => f.endsWith(".task.ts"));
    const ids = await Promise.all(files.map(async (f) => ((await import(`./${f.replace(/\.task\.ts$/, "")}.task.ts`)) as { default: { id: string } }).default.id));
    expect(ids.sort()).toEqual(ALL.map((t) => t.id).sort());
  });

  // Last, so every case it reads has run: this file's and the planted files' imported above. A case that reads a
  // grader's regex directly credits no grader, so every case must also have run and passed: none skipped, todo or
  // expected to fail.
  it("every minefield of every P4 task fired in a case that passed, here or in a planted file imported above, and none was skipped", ({ task }) => {
    const all = (ts: RunnerTask[]): RunnerTestCase[] => ts.flatMap((x) => (x.type === "test" ? [x] : x.type === "suite" ? all(x.tasks) : []));
    const cases = all(task.file.tasks).filter((c) => c !== task);
    const imported = ["T-P4-07's graders", "the build graders", "T-P4-13's graders", "T-P4-20's graders", "T-P4-15's graders", "T-P4-10's graders", "T-P4-16's graders"].map((s) => `[P4] ${s}, planted`);
    expect(task.file.tasks.map((x) => x.name)).toEqual(expect.arrayContaining([...imported, "[P4] tier 2 under the scripted fake", "[P4] the tier-2 graders, planted", "[P4] the slot's p4 op and reader"]));
    const notPassed = cases.filter((c) => !(c.mode === "run" && !c.fails && c.result?.state === "pass")).map((c) => c.name);
    const unfired = ALL.flatMap((t) => t.graders.filter((g) => g.kind === "minefield" && !fired.has(g)).map((g) => `${t.id} ${g.name}`));
    expect({ notPassed, unfired }).toEqual({ notPassed: [], unfired: [] });
  });
});
