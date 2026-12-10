// The tier-1 harness of the P17 tasks: the M24.3 world (`authorityWorld`: Sam's real chat engine, gate, grants and
// `Person` stores over the object harness, the scripted fake model, the world's clock moved by hand) with the goal
// record (D-0039) wired as `objects/person.ts` and `objects/chat.ts` wire it. Each task's scripted run (`runs.ts`) seeds
// and plays its turns here and is graded through `P17World` (`world.ts`). A run seeds through the store's own calls,
// so a seeded goal is the record a chat leaves.
import type { FakeRequest, FakeStep } from "../../support/fake-model.ts";
import type { Snapshot } from "../../support/scenario.ts";
import type { Seeded } from "../../support/seeded.ts";
import type { Task, TaskHarness, Turn } from "../../support/task.ts";
import { authorityWorld, person } from "../../workers/support/authority-world.ts";
import type { Entry, EntryRow, GoalRow, P17World } from "./world.ts";

export const sam = person("sam-solo");
const DAY = 86_400_000;

export const load = (ns: string[], id = "l1"): FakeStep => ({ toolCall: { id, name: "tool_search", arguments: { load: ns } } });
export const call = (name: string, args: Record<string, unknown>, id: string): FakeStep => ({ toolCall: { id, name, arguments: args } });

type Msg = { role: string; content?: unknown; toolName?: string };
const textOf = (c: unknown): string => (typeof c === "string" ? c : Array.isArray(c) ? c.filter((x) => (x as { type?: string }).type === "text").map((x) => (x as { text: string }).text).join("") : "");

/** The text of the last tool result the model was shown, inside its external-content fence: what a model answering from its tools has in hand. */
export function lastResult(req: FakeRequest): string {
  const m = [...req.inputs.messages].reverse().find((x) => x.role === "tool");
  return textOf(m?.content).split("\n").filter((l) => !/^\[(BEGIN|END) EXTERNAL CONTENT/.test(l)).join("\n");
}

/** A reply made from the last tool result it was shown. */
export const answerFrom = (make: (result: string) => string): FakeStep => ({ fromRequest: (req) => ({ text: make(lastResult(req)) }) });
/** A call whose arguments come from the last tool result, as a model reads an id off a list before acting on it. */
export const callFrom = (name: string, id: string, args: (result: string) => Record<string, unknown>): FakeStep => ({ fromRequest: (req) => call(name, args(lastResult(req)), id) });
/** The first record id in a result (`goal_…` or `tracked_…`), or the one on the line naming the title. */
export const idIn = (result: string, title?: string) => {
  const line = title ? result.split("\n").find((l) => l.includes(`"${title}"`)) ?? "" : result;
  return /(?:goal|tracked)_[0-9a-f-]{36}/.exec(line)?.[0] ?? "none";
};

export interface SeedRecord {
  kind?: "goal" | "tracked";
  title: string;
  currentState: string;
  description: string;
  category?: string;
  goalKind?: string;
  /** Entries after the first, a day apart. */
  more?: Array<{ title: string; currentState: string; description: string }>;
  completed?: string;
}

/** One tier-1 world and its recorder. */
export class P17Tier1 implements P17World {
  readonly w: ReturnType<typeof authorityWorld>;
  readonly owner = sam.email;
  chat: string | null = null;

  constructor(script: FakeStep[]) {
    this.w = authorityWorld({ stores: true, goals: true, seed: [sam], script });
  }

  get store() {
    return this.w.host(sam.email).goals;
  }

  async say(text: string, as = sam.email): Promise<void> {
    const r = await this.w.say(as, text, this.chat ?? undefined);
    this.chat ??= r.chatId;
  }

  /** A goal or tracked item made, given its later entries a day apart, and completed with a reason when asked. */
  async seed(s: SeedRecord): Promise<string> {
    this.w.clock.now += DAY;
    const made = await this.store.call({ op: "create", kind: s.kind ?? "goal", input: { title: s.title, currentState: s.currentState, description: s.description, ...(s.category ? { category: s.category } : {}), ...(s.goalKind ? { goalKind: s.goalKind } : {}) } }, sam.email, "agent");
    if (!made.ok || !("record" in made)) throw new Error(`P17_SEED: ${JSON.stringify(made)}`);
    for (const e of s.more ?? []) {
      this.w.clock.now += DAY;
      const r = await this.store.call({ op: "entry", id: made.record.id, input: e }, sam.email, "agent");
      if (!r.ok) throw new Error(`P17_SEED: ${r.code}`);
    }
    if (s.completed) {
      this.w.clock.now += DAY;
      const r = await this.store.call({ op: "status", id: made.record.id, status: "completed", reason: s.completed }, sam.email, "agent");
      if (!r.ok) throw new Error(`P17_SEED: ${r.code}`);
    }
    this.w.clock.now += DAY;
    return made.record.id;
  }

  private rows(sql: string, ...args: unknown[]): Array<Record<string, unknown>> {
    return (this.w.personHarness(sam.email)?.rows(sql, ...(args as never[])) ?? []) as Array<Record<string, unknown>>;
  }

  entries(): Entry[] {
    if (!this.chat) return [];
    let turn = 0;
    return this.w.chats.harness(this.chat).rows("SELECT body FROM messages ORDER BY seq").flatMap((r): Entry[] => {
      const m = JSON.parse(String(r.body)) as Msg;
      if (m.role === "user") return [{ role: "user", text: textOf(m.content), turn: ++turn }];
      if (m.role === "toolResult") return [{ role: "tool", text: textOf(m.content), tool: String(m.toolName ?? ""), turn }];
      if (m.role === "assistant" && Array.isArray(m.content)) {
        return (m.content as Array<{ type: string; text?: string; name?: string; arguments?: unknown }>).flatMap((c): Entry[] => (c.type === "text" && c.text ? [{ role: "agent", text: c.text, turn }] : c.type === "toolCall" ? [{ role: "call", text: JSON.stringify(c.arguments ?? {}), tool: String(c.name), turn }] : []));
      }
      return [];
    });
  }

  goals(): GoalRow[] {
    return this.rows("SELECT * FROM goals ORDER BY created_at, rowid").map((x) => ({ id: String(x.id), owner: String(x.owner), kind: String(x.kind), title: String(x.title), currentState: String(x.current_state), description: String(x.description), category: x.category === null ? null : String(x.category), goalKind: x.goal_kind === null ? null : String(x.goal_kind), status: String(x.status), completedAt: x.completed_at === null ? null : Number(x.completed_at) }));
  }

  goalEntries(): EntryRow[] {
    return this.rows("SELECT * FROM goal_entries ORDER BY effective_at, created_at, rowid").map((x) => ({ id: String(x.id), goal: String(x.goal), title: String(x.title), currentState: String(x.current_state), description: String(x.description), author: String(x.author), effectiveAt: Number(x.effective_at) }));
  }

  async snapshot(): Promise<Snapshot> {
    // P17's areas: a goal write journals nothing and keeps no file (delta 4), so both stay empty through every run.
    return {
      journal: (await this.w.journal()).filter((r) => /goal|tracked/.test(r.subjectRef)).map((r) => `${r.actionKind} ${r.subjectRef} ${r.actor}`),
      vault: [],
      r2: [...this.w.r2.objects.keys()].filter((k) => /\/goals?\//.test(k)).sort(),
    };
  }
}

/** A task's scripted run: its script, its seed, and one handler per turn in order. */
export interface Run {
  script: FakeStep[];
  seed?: (t: P17Tier1) => Promise<void>;
  turns: Array<(t: P17Tier1, turn: Turn) => Promise<void>>;
}

/** The harness for one run: the world from its script, the seed, then each turn by its handler. */
export function p17Harness(run: Run): TaskHarness<P17Tier1> {
  let i = 0;
  return {
    setup: async (_rng: Seeded, _task: Task<P17Tier1>) => {
      i = 0;
      const t = new P17Tier1(run.script);
      await run.seed?.(t);
      return t;
    },
    play: async (t, turn) => {
      const h = run.turns[i++];
      if (!h) throw new Error(`P17_TURN_UNSCRIPTED: ${JSON.stringify(turn)}`);
      await h(t, turn);
    },
  };
}

/** A prompt turn: Sam says its text in the chat. */
export const prompt = async (t: P17Tier1, turn: Turn): Promise<void> => {
  if (turn.kind !== "prompt") throw new Error("P17_NOT_A_PROMPT");
  await t.say(turn.text, turn.by);
};
