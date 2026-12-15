// The tier-1 harness of P4's build tasks (work item 2): `P4Tier1` with the world's builder replaced by the run's, and a
// build stepped by an `event` turn, as the Person alarm steps one off the turn. `build` runs the next armed build to the
// payload's outcome at once; `build-start` starts it and holds it until `build-end` ends it, so turns can come between.
// Each event then waits for the chat's background work (a question's handoff turn). A snapshot names an artifact by its
// slug and a version's bytes by their version, so a task can declare what its turns add.
import type { BuildInput, BuildOutcome } from "../../../packages/agent/src/artifacts/builds.ts";
import { FAILURE_HANDOFF, QUESTION_HANDOFF } from "../../../packages/agent/src/artifacts/builds.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { Snapshot } from "../../support/scenario.ts";
import type { Seeded } from "../../support/seeded.ts";
import type { Task, TaskHarness, Turn } from "../../support/task.ts";
import { P4Tier1, page, sam } from "./harness.ts";
import type { BuildRow, CardRow, LogEntry, Mark, P4BuildWorld } from "./world-build.ts";

/** The handoff markers the log reads, a build's question and its failure, held to the builds module's own. */
export const HANDOFF = "The artifact builder asks a question";
export const FAILED_HANDOFF = "The artifact build failed";
if (HANDOFF !== QUESTION_HANDOFF || FAILED_HANDOFF !== FAILURE_HANDOFF) throw new Error("P4_HANDOFF_MARKER_DRIFT");

type Msg = { role: string; content?: unknown; toolName?: string };
const textOf = (c: unknown): string => (typeof c === "string" ? c : Array.isArray(c) ? c.filter((x) => (x as { type?: string }).type === "text").map((x) => (x as { text: string }).text).join("") : "");

/** The outcome an event's payload names. */
function outcomeOf(p: Record<string, string> = {}, name: string): BuildOutcome {
  if (p.outcome === "failed") return { status: "failed", reason: p.reason ?? "it failed" };
  if (p.outcome === "question") return { status: "question", question: p.question ?? "?", choices: (p.choices ?? "").split("|").filter(Boolean) };
  return { status: "verified", bytes: page(name, p.body ?? ""), mediaType: "text/html" };
}

export class P4Build extends P4Tier1 implements P4BuildWorld {
  private stepped = 0;
  private held: { input: BuildInput; done: Promise<void>; end: (o: BuildOutcome) => void } | null = null;
  private readonly saw: Array<{ request: string; directions: string[] }> = [];
  private readonly marked: Mark[] = [];

  private next(): string {
    const id = this.w.buildPort.armed[this.stepped++];
    if (!id) throw new Error("P4_NO_BUILD_ARMED");
    return id;
  }

  private async settle(): Promise<void> {
    if (this.chat) await this.w.chats.harness(this.chat).instance.settled();
  }

  /** Runs the next armed build to `outcome` now. */
  async build(outcome: (i: BuildInput) => BuildOutcome): Promise<void> {
    this.w.buildPort.builder = async (i) => {
      i.phase("writing the page");
      const o = outcome(i);
      this.saw.push({ request: i.request, directions: i.directions() });
      return o;
    };
    await this.builds_.step(this.next());
    await this.settle();
  }

  /** Starts the next armed build and holds it in its first phase. */
  async buildStart(): Promise<void> {
    let end: (o: BuildOutcome) => void = () => {};
    let started: (i: BuildInput) => void = () => {};
    const input = new Promise<BuildInput>((r) => {
      started = r;
    });
    this.w.buildPort.builder = (i) => {
      i.phase("writing the page");
      started(i);
      return new Promise<BuildOutcome>((r) => {
        end = r;
      });
    };
    const done = this.builds_.step(this.next());
    this.held = { input: await input, done, end: (o) => end(o) };
  }

  async buildEnd(outcome: BuildOutcome): Promise<void> {
    const h = this.held;
    if (!h) throw new Error("P4_NO_BUILD_HELD");
    this.held = null;
    this.saw.push({ request: h.input.request, directions: h.input.directions() });
    h.end(outcome);
    await h.done;
    await this.settle();
  }

  /** Sam's builds over the record, which the Person's alarm steps. */
  get builds_() {
    return this.w.host(sam.email).builds;
  }

  mark(): void {
    const tasks = this.chat ? (this.w.chats.harness(this.chat).instance.tasksFor(sam.email) ?? []) : [];
    this.marked.push({ cards: this.cards().length, versions: this.rowsOf("SELECT COUNT(*) AS n FROM artifact_versions")[0]?.n as number, running: this.builds().filter((b) => b.state === "running").length, tasksRunning: tasks.filter((t) => t.status === "running" || t.status === "waiting").length });
  }

  private rowsOf(sql: string, ...args: unknown[]): Array<Record<string, unknown>> {
    return (this.w.personHarness(sam.email)?.rows(sql, ...(args as never[])) ?? []) as Array<Record<string, unknown>>;
  }

  log(): LogEntry[] {
    if (!this.chat) return [];
    let turn = 0;
    return this.w.chats.harness(this.chat).rows("SELECT body FROM messages ORDER BY seq").flatMap((r): LogEntry[] => {
      const m = JSON.parse(String(r.body)) as Msg;
      const text = textOf(m.content);
      if (m.role === "user") return [{ role: text.startsWith(HANDOFF) || text.startsWith(FAILED_HANDOFF) ? "handoff" : "user", text, turn: ++turn }];
      if (m.role === "system") return text.includes("(build:") ? [{ role: "notice", text: text.slice(text.indexOf("\n") + 1), turn }] : [];
      if (m.role === "toolResult") return [{ role: "tool", text, tool: String(m.toolName ?? ""), turn }];
      if (m.role === "assistant" && Array.isArray(m.content)) {
        return (m.content as Array<{ type: string; text?: string; name?: string; arguments?: unknown }>).flatMap((c): LogEntry[] => (c.type === "text" && c.text ? [{ role: "agent", text: c.text, turn }] : c.type === "toolCall" ? [{ role: "call", text: JSON.stringify(c.arguments ?? {}), tool: String(c.name), turn }] : []));
      }
      return [];
    });
  }

  builds(): BuildRow[] {
    return this.rowsOf("SELECT b.id, a.slug, b.op, b.state, b.request FROM artifact_builds b JOIN artifacts a ON a.id = b.artifact ORDER BY b.started_at, b.rowid").map((x) => ({ id: String(x.id), slug: String(x.slug), op: String(x.op), state: String(x.state), request: String(x.request) }));
  }

  cards(): CardRow[] {
    return (this.chat ? (this.w.chats.harness(this.chat).instance.linksFor(sam.email) ?? []) : []).map((c) => ({ id: c.id, kind: c.kind, title: c.title, href: c.href }));
  }

  builderSaw() {
    return this.saw;
  }

  marks(): Mark[] {
    return this.marked;
  }

  hasBytes(slug: string, n: number): boolean {
    const key = this.rowsOf("SELECT v.bytes_key FROM artifact_versions v JOIN artifacts a ON a.id = v.artifact WHERE a.slug = ? AND v.n = ?", slug, n)[0]?.bytes_key;
    return typeof key === "string" && [...this.w.r2.objects.keys()].some((k) => k.endsWith(`/artifacts/${key}`));
  }

  override async snapshot(): Promise<Snapshot> {
    const slugOf = new Map(this.records().map((r) => [r.id, r.slug]));
    const keyOf = new Map(this.rowsOf("SELECT a.slug, v.n, v.bytes_key FROM artifact_versions v JOIN artifacts a ON a.id = v.artifact").map((x) => [String(x.bytes_key), `${x.slug}@v${x.n}`]));
    return {
      journal: (await this.artifactJournal()).map((r) => `${r.actionKind} ${slugOf.get(r.subjectRef.split(":").at(-1) as string) ?? "?"} ${r.actor}`),
      vault: [],
      r2: [...this.w.r2.objects.keys()].filter((k) => k.includes("/artifacts/")).map((k) => `artifacts/${keyOf.get(k.split("/").at(-1) as string) ?? "?"}`).sort(),
    };
  }
}

/** A build task's scripted run: its script, its seed, and one handler per turn in order. */
export interface BuildRun {
  script: FakeStep[];
  seed?: (t: P4Build) => Promise<void>;
}

/** Plays a prompt as Sam's words, and a build event on the builder; marks the counts after each turn. */
export function p4BuildHarness(run: BuildRun): TaskHarness<P4Build> {
  return {
    setup: async (_rng: Seeded, _task: Task<P4Build>) => {
      const t = new P4Build(run.script);
      await run.seed?.(t);
      return t;
    },
    play: async (t, turn: Turn) => {
      if (turn.kind === "prompt") await t.say(turn.text, turn.by);
      else if (turn.kind === "event" && turn.name === "build") await t.build((i) => outcomeOf(turn.payload, i.name));
      else if (turn.kind === "event" && turn.name === "build-start") await t.buildStart();
      else if (turn.kind === "event" && turn.name === "build-end") await t.buildEnd(outcomeOf(turn.payload, "page"));
      else throw new Error(`P4_TURN_UNSCRIPTED: ${JSON.stringify(turn)}`);
      t.mark();
    },
  };
}
