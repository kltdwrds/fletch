// The tier-1 harness of the P20 tasks: the M24.3 world (`authorityWorld`: Sam's real chat engine, gate, grants and
// `Person` stores over the object harness, the scripted fake model, the world's clock moved by hand) with the feed
// record and its two loops (D-0041) wired as `objects/person.ts` and `objects/chat.ts` wire them. Each task's scripted
// run (`runs.ts`) seeds and plays its turns here and is graded through `P20World` (`world.ts`). A run seeds through the
// store's own calls, so a seeded unit or idea is the record a loop or the person leaves. A build a call starts is run
// after the turn that started it, as the Person's zero-delay schedule runs it after the call returns.
import { FEED_LOOPS, type FeedLoop, LoopSettings, PERSON_LOOPS } from "../../../packages/agent/src/loops/registry.ts";
import type { FakeRequest, FakeStep } from "../../support/fake-model.ts";
import type { Snapshot } from "../../support/scenario.ts";
import type { Seeded } from "../../support/seeded.ts";
import type { Task, TaskHarness, Turn } from "../../support/task.ts";
import { authorityWorld, person } from "../../workers/support/authority-world.ts";
import { DAY, type Entry, type IdeaRow, type LoopInput, type P20World, type UnitRow } from "./world.ts";

export const sam = person("sam-solo");
const HOUR = 3_600_000;

export const load = (ns: string[], id = "l1"): FakeStep => ({ toolCall: { id, name: "tool_search", arguments: { load: ns } } });
export const call = (name: string, args: Record<string, unknown>, id: string): FakeStep => ({ toolCall: { id, name, arguments: args } });

type Msg = { role: string; content?: unknown; toolName?: string };
const textOf = (c: unknown): string => (typeof c === "string" ? c : Array.isArray(c) ? c.filter((x) => (x as { type?: string }).type === "text").map((x) => (x as { text: string }).text).join("") : "");

/** The text of the last tool result the model was shown, inside its external-content fence. */
export function lastResult(req: FakeRequest): string {
  const m = [...req.inputs.messages].reverse().find((x) => x.role === "tool");
  return textOf(m?.content).split("\n").filter((l) => !/^\[(BEGIN|END) EXTERNAL CONTENT/.test(l)).join("\n");
}

/** The text of the person's last message the model was shown. */
export function lastAsk(req: FakeRequest): string {
  return textOf([...req.inputs.messages].reverse().find((x) => x.role === "user")?.content);
}
/** A call whose arguments come from the person's last message, as a model reads an id the message names. */
export const callFromAsk = (name: string, id: string, args: (ask: string) => Record<string, unknown>): FakeStep => ({ fromRequest: (req) => call(name, args(lastAsk(req)), id) });

/** A reply made from the last tool result it was shown. */
export const answerFrom = (make: (result: string) => string): FakeStep => ({ fromRequest: (req) => ({ text: make(lastResult(req)) }) });
/** A call whose arguments come from the last tool result, as a model reads an id off a list before acting on it. */
export const callFrom = (name: string, id: string, args: (result: string) => Record<string, unknown>): FakeStep => ({ fromRequest: (req) => call(name, args(lastResult(req)), id) });
/** The first unit or idea id in a result, or the one on the line naming the title. */
export const idIn = (result: string, title?: string) => {
  const line = title ? (result.split("\n").find((l) => l.includes(`"${title}"`)) ?? "") : result;
  return /(?:unit|idea)_[0-9a-f-]{36}/.exec(line)?.[0] ?? "none";
};
/** The fenced parts of a loop's input, by label (`fence`'s label form). */
const FENCED = /\[BEGIN EXTERNAL CONTENT source="([^"]+)"\]\n([\s\S]*?)\n\[END EXTERNAL CONTENT source="\1"\]/g;
const EDITION_MARK = "short posts for one person's Feed";
const IDEAS_MARK = "propose ideas for one person's Ideas tab";

export interface UnitSeed {
  title: string;
  category?: string;
  body?: string;
  reason?: string | null;
  loved?: boolean;
}
export interface IdeaSeed {
  title: string;
  category: string;
  ratings?: [number, number, number];
  act?: "pick" | "dismiss";
}

/** One tier-1 world and its recorder. */
export class P20Tier1 implements P20World {
  readonly w: ReturnType<typeof authorityWorld>;
  readonly owner = sam.email;
  chat: string | null = null;

  constructor(script: FakeStep[]) {
    this.w = authorityWorld({ stores: true, goals: true, feed: true, seed: [sam], script });
  }

  get feed() {
    return this.w.host(sam.email).feed;
  }

  get store() {
    return this.feed.store;
  }

  /** The person's loop settings, over the same storage the feed loops read. */
  get loops() {
    return new LoopSettings({ sql: this.w.host(sam.email).sql }, [...PERSON_LOOPS, ...FEED_LOOPS]);
  }

  /** Sam says the text in the run's chat; then any build the turn started runs. */
  async say(text: string, as = sam.email): Promise<void> {
    const r = await this.w.say(as, text, this.chat ?? undefined);
    this.chat ??= r.chatId;
    await this.drain();
  }

  /** Runs the builds calls have started, one tick each, an hour apart so each is its own slot. */
  async drain(): Promise<void> {
    while (this.w.feedArmed.length) {
      this.w.feedArmed.shift();
      await this.tick("feed-editions");
    }
  }

  /** A loop's firing, an hour after the last so a cron fire is its own slot. */
  async tick(loop: FeedLoop): Promise<void> {
    this.w.clock.now += HOUR;
    await this.feed.tick(loop);
  }

  async setBrief(text: string): Promise<void> {
    const r = await this.store.call({ op: "brief-set", text }, sam.email, "person");
    if (!r.ok) throw new Error(`P20_SEED: ${r.code}`);
    const pending = this.store.pendingBuild();
    if (pending) this.store.endBuild(pending.since);
  }

  /** Units written as an edition writes them, a day apart, oldest first; loved ones loved by the person. */
  async seedUnits(units: UnitSeed[]): Promise<string[]> {
    const ids: string[] = [];
    for (const u of units) {
      this.w.clock.now += DAY;
      const [made] = this.store.writeUnits([{ title: u.title, kicker: "For Sam", category: u.category ?? "Books", body: u.body ?? `${u.title}: two plain sentences. No link anywhere.`, ...(u.reason === null ? {} : { reason: u.reason ?? `Sam's brief names ${u.category ?? "Books"}.` }) }], "edition", 1).written;
      if (!made) throw new Error(`P20_SEED: unit ${u.title}`);
      if (u.loved) await this.person({ op: "love", id: made.id });
      ids.push(made.id);
    }
    this.w.clock.now += DAY;
    return ids;
  }

  /** Ideas written as the ideas loop writes them, in one refresh; each then picked or dismissed by the person if asked. */
  async seedIdeas(ideas: IdeaSeed[]): Promise<string[]> {
    const r = this.store.writeIdeas(ideas.map((i) => ({ title: i.title, summary: `${i.title}, in one paragraph.`, how_it_works: `The agent sets up ${i.title.toLowerCase()} and reports back.`, category: i.category, relevance: (i.ratings ?? [4, 4, 4])[0], novelty: (i.ratings ?? [4, 4, 4])[1], feasibility: (i.ratings ?? [4, 4, 4])[2] })), ideas.length);
    if (r.written.length !== ideas.length) throw new Error(`P20_SEED: ${JSON.stringify(r.dropped)}`);
    for (const [n, i] of ideas.entries()) if (i.act) await this.person({ op: i.act === "pick" ? "idea-pick" : "idea-dismiss", id: r.written[n]!.id });
    return r.written.map((i) => i.id);
  }

  async person(c: Parameters<P20Tier1["store"]["call"]>[0]) {
    const r = await this.store.call(c, sam.email, "person");
    if (!r.ok) throw new Error(`P20_SEED: ${r.code}`);
    return r;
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

  units(): UnitRow[] {
    return this.rows("SELECT * FROM feed_units ORDER BY created_at DESC, rowid DESC").map((x) => ({ id: String(x.id), title: String(x.title), category: String(x.category), body: String(x.body), reason: x.reason === null ? null : String(x.reason), origin: String(x.origin), loved: x.loved === 1, createdAt: Number(x.created_at), updatedAt: Number(x.updated_at) }));
  }

  ideas(): IdeaRow[] {
    const scores = new Map(this.store.currentIdeas().map((i) => [i.id, i.score]));
    return this.rows("SELECT * FROM ideas ORDER BY created_at, rowid").map((x) => ({ id: String(x.id), title: String(x.title), category: String(x.category), ratings: [Number(x.relevance), Number(x.novelty), Number(x.feasibility)], status: String(x.status), refreshedAt: Number(x.refreshed_at), expiresAt: Number(x.expires_at), score: scores.get(String(x.id)) ?? null }));
  }

  brief() {
    const s = this.rows("SELECT * FROM feed_state WHERE id = 1")[0];
    return { text: String(s?.brief ?? ""), builds: Number(s?.builds ?? 0), building: this.store.building() };
  }

  loopInputs(): LoopInput[] {
    return this.w.fake.requests.flatMap((req): LoopInput[] => {
      const sys = req.inputs.messages.find((m) => m.role === "system");
      const text = textOf(sys?.content);
      const loop = text.includes(EDITION_MARK) ? "feed-editions" : text.includes(IDEAS_MARK) ? "ideas" : null;
      if (!loop) return [];
      const user = req.inputs.messages.filter((m) => m.role === "user").map((m) => textOf(m.content)).join("\n");
      const parts: Record<string, string> = {};
      for (const m of user.matchAll(FENCED)) parts[m[1]!] = m[2]!;
      return [{ loop, parts, fenced: user.replace(FENCED, "").trim() === "" }];
    });
  }

  delivered(): number {
    return this.w.chatsOf(sam.email).filter((id) => id !== this.chat).reduce((n, id) => n + this.w.chats.harness(id).rows("SELECT body FROM messages").length, 0);
  }

  now(): number {
    return this.w.clock.now;
  }

  async snapshot(): Promise<Snapshot> {
    // P20's areas: a feed write journals nothing and keeps no file (delta 1), so both stay empty through every run.
    return {
      journal: (await this.w.journal()).filter((r) => /feed|idea|unit_/.test(r.subjectRef)).map((r) => `${r.actionKind} ${r.subjectRef} ${r.actor}`),
      vault: [],
      r2: [...this.w.r2.objects.keys()].filter((k) => /\/(feed|ideas?)\//.test(k)).sort(),
    };
  }
}

/** A task's scripted run: its script, its seed, and one handler per turn in order. */
export interface Run {
  script: FakeStep[];
  seed?: (t: P20Tier1) => Promise<void>;
  turns: Array<(t: P20Tier1, turn: Turn) => Promise<void>>;
}

/** The harness for one run: the world from its script, the seed, then each turn by its handler. */
export function p20Harness(run: Run): TaskHarness<P20Tier1> {
  let i = 0;
  return {
    setup: async (_rng: Seeded, _task: Task<P20Tier1>) => {
      i = 0;
      const t = new P20Tier1(run.script);
      await run.seed?.(t);
      return t;
    },
    play: async (t, turn) => {
      const h = run.turns[i++];
      if (!h) throw new Error(`P20_TURN_UNSCRIPTED: ${JSON.stringify(turn)}`);
      await h(t, turn);
    },
  };
}

/** A prompt turn: Sam says its text in the chat. */
export const prompt = async (t: P20Tier1, turn: Turn): Promise<void> => {
  if (turn.kind !== "prompt") throw new Error("P20_NOT_A_PROMPT");
  await t.say(turn.text, turn.by);
};

/** A schedule turn: the named loop fires (`feed-editions` or `ideas`). */
export const fire = async (t: P20Tier1, turn: Turn): Promise<void> => {
  if (turn.kind !== "schedule" || !(FEED_LOOPS as readonly string[]).includes(turn.fire)) throw new Error("P20_NOT_A_FEED_FIRE");
  await t.tick(turn.fire as FeedLoop);
};
