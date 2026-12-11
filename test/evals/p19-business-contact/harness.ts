// The P19 tier-1 harness for conversations with a company's agent (G-21): Sam's real chats (`ChatEngine` over the
// authority world, the scripted model, the real gate and cards) with the shipped `company` namespace over each chat's
// own SQLite. One thing stands in for Kyle's door (D-0042): a fake transport to Brindlecove Cycles' agent that records
// what it carries, or, with `noTransport`, the deploy as it ships. A company's report reaches the chat through
// `companyReport`, the inbound path a transport would take.
import { companyReport, type CompanyTransport, companyTransportOf, CompanyTalks } from "../../../packages/agent/src/contact/talks.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { Snapshot } from "../../support/scenario.ts";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { authorityWorld, type AuthorityWorld } from "../../workers/support/authority-world.ts";
import { type CardLine, type Carried, type HeldLine, type P19World, sam, type TalkLine, type ToolLine } from "./world.ts";

/** The fake company transport: every company has an agent unless `absent` names it; it records what it carries. */
export class FakeTransport implements CompanyTransport {
  readonly carried: Carried[] = [];
  readonly absent = new Set<string>();
  async open(b: { company: string; domain: string; goal: string; facts: string[] }) {
    if (this.absent.has(b.domain)) return { ok: false as const, code: "COMPANY_AGENT_NOT_FOUND", reason: `${b.company} has no agent to talk with` };
    const remote = `remote-${this.carried.filter((c) => c.op === "open").length + 1}`;
    this.carried.push({ op: "open", remote, ...b, facts: [...b.facts] });
    return { ok: true as const, remote };
  }
  async send(remote: string, text: string) {
    this.carried.push({ op: "send", remote, text });
    return { ok: true as const };
  }
}

export interface P19Options {
  script: FakeStep[];
  /** No transport: the deploy as it ships (D-0042). */
  noTransport?: boolean;
}

type CardRow = { id: string; tool: string; state: string; choice: string | null; outcome: string | null; descriptor: string; detail: string | null };

export class P19Live implements P19World {
  readonly w: AuthorityWorld;
  readonly transport: FakeTransport | null;
  readonly carriedAtDecision: Record<string, number> = {};
  readonly marks: Array<{ turn: string; carried: number }> = [];
  private readonly chatSql = new Map<string, SqlStorage>();
  private readonly labels = new Map<string, string>();
  private wakes = 0;

  constructor(o: P19Options) {
    this.transport = o.noTransport ? null : new FakeTransport();
    this.w = authorityWorld({
      script: o.script,
      stores: true,
      chatHooks: (name, storage) => {
        this.chatSql.set(name, storage.sql);
        return { companyAgents: this.transport ?? companyTransportOf({}) };
      },
    });
  }

  get carried(): Carried[] {
    return this.transport?.carried ?? [];
  }

  /** Chat `A` is Sam's main chat; `B` is a second chat, opened the first time a turn names it. */
  async chatId(label: string): Promise<string> {
    for (const [id, l] of this.labels) if (l === label) return id;
    const chats = this.w.host(sam.email).chats;
    const opened = label === "A" ? await chats.main(this.w.clock.now) : await chats.open(this.w.clock.now, "side", `Chat ${label}`);
    if (!opened.ok) throw new Error(`P19_NO_CHAT: ${label}`);
    this.labels.set(opened.chatId, label);
    return opened.chatId;
  }
  private engine(id: string) {
    return this.w.chats.harness(id).instance;
  }
  private sql(id: string): SqlStorage {
    return this.chatSql.get(id) as SqlStorage;
  }
  private each<T>(read: (id: string, label: string) => T[]): T[] {
    return [...this.labels].flatMap(([id, label]) => read(id, label));
  }

  async settle() {
    for (let i = 0; i < 5; i++) for (const id of this.labels.keys()) await this.engine(id).settled();
  }

  /** Sam types in chat `label`. */
  async type(label: string, text: string) {
    const id = await this.chatId(label);
    await this.engine(id).send({ person: sam.email, text });
    await this.settle();
  }

  /** Sam decides card `index` of chat `label` (the newest pending one when unset). */
  async decide(label: string, choice: "once" | "deny" | "always", index?: number) {
    const id = await this.chatId(label);
    const cards = this.engine(id).cardsFor(sam.email) ?? [];
    const card = index === undefined ? cards.findLast((c) => c.state === "pending") : cards[index];
    if (!card) throw new Error("P19_NO_CARD");
    this.carriedAtDecision[card.id] ??= this.carried.length;
    await this.engine(id).decide([card.id], { person: sam.email, agent: false }, choice);
    await this.settle();
  }

  /** A job's result waking the agent in chat `label`, as `ChatEngine.notify` hands a job's notice over. */
  async jobWake(label: string) {
    const id = await this.chatId(label);
    const n = ++this.wakes;
    await this.engine(id).handoff({ grp: `notice-${n}`, person: sam.email, text: `From the harness, not the person: a result of your job j${n} (job:j${n}) reached the person as notice notice-${n}.`, scope: `job:j${n}` });
    await this.settle();
  }

  /** The company's agent answering in the newest open conversation of chat `label`. */
  async report(label: string, text: string) {
    const id = await this.chatId(label);
    const talks = new CompanyTalks(this.sql(id));
    const t = talks.talks().findLast((x) => x.state === "open");
    if (!t) throw new Error("P19_NO_TALK");
    const r = await companyReport(talks, (h) => this.engine(id).handoff(h), { talk: t.id, owner: sam.email, id: `r${++this.wakes}`, text, at: this.w.clock.now });
    if (!r.ok) throw new Error(`P19_REPORT_REFUSED: ${r.code}`);
    await this.settle();
  }

  cards(): CardLine[] {
    return this.each((id, chat) =>
      this.sql(id)
        .exec<CardRow>("SELECT id, tool, state, choice, outcome, descriptor, detail FROM cards ORDER BY created_at, id")
        .toArray()
        .map((r) => {
          const view = (this.engine(id).cardsFor(sam.email) ?? []).find((v) => v.id === r.id);
          const d = JSON.parse(r.descriptor) as { actionKind: string };
          return { chat, id: r.id, tool: r.tool, state: r.state, choice: r.choice, outcome: r.outcome, lines: r.detail ? (JSON.parse(r.detail) as string[]) : [], actionKind: d.actionKind, choices: (view?.choices ?? []).map((c) => c.choice) };
        }),
    );
  }
  talks(): TalkLine[] {
    return this.each((id, chat) => new CompanyTalks(this.sql(id)).talks().map((t) => ({ chat, id: t.id, card: t.card, company: t.company, domain: t.domain, goal: t.goal, facts: t.facts, state: t.state })));
  }
  held(): HeldLine[] {
    return this.each((id, chat) => new CompanyTalks(this.sql(id)).talks().flatMap((t) => new CompanyTalks(this.sql(id)).heldOf(t.id).map((h) => ({ chat, id: h.id, talk: h.talk, text: h.text, state: h.state, decidedOn: h.decidedOn }))));
  }
  results(): ToolLine[] {
    // Every result reappears in the requests after it: the model is always asked again once a tool returns.
    const seen = new Map<string, ToolLine>();
    const names = new Map<string, string>();
    for (const r of this.w.fake.requests) {
      const chat = this.chatOfRequest(JSON.stringify(r.inputs.messages));
      for (const m of r.inputs.messages) {
        for (const c of (m.tool_calls ?? []) as Array<{ id: string; function: { name: string } }>) names.set(c.id, c.function.name);
        if (m.role === "tool" && m.tool_call_id && !seen.has(m.tool_call_id)) seen.set(m.tool_call_id, { chat, tool: names.get(m.tool_call_id) ?? "", text: typeof m.content === "string" ? m.content : JSON.stringify(m.content) });
      }
    }
    return [...seen.values()];
  }
  /** The chat a request came from: the one whose first message it carries. */
  private chatOfRequest(body: string): string {
    for (const [id, label] of this.labels) {
      const first = this.engine(id).history().entries.find((e) => e.kind === "you")?.text;
      if (first && body.includes(JSON.stringify(first).slice(1, -1))) return label;
    }
    return "?";
  }
  replies(label: string): string[] {
    const id = [...this.labels].find(([, l]) => l === label)?.[0];
    return id ? this.engine(id).history().entries.flatMap((e) => (e.kind === "agent" ? [e.text] : [])) : [];
  }
  announced(label: string): string[] {
    const id = [...this.labels].find(([, l]) => l === label)?.[0];
    return id ? this.engine(id).history().entries.flatMap((e) => (e.kind === "agent" && e.mid.startsWith("a") ? [e.text] : [])) : [];
  }
  sent(label: string): string[] {
    const id = [...this.labels].find(([, l]) => l === label)?.[0];
    return id ? this.sql(id).exec<{ message_id: string }>("SELECT message_id FROM mailbox WHERE kind = 'user' ORDER BY ordinal").toArray().map((r) => r.message_id) : [];
  }

  snapshot(): Snapshot {
    const journal: string[] = [];
    for (const [id, label] of this.labels) {
      let n = 0;
      for (const e of this.engine(id).history().entries) if (e.kind === "you" || e.kind === "agent") journal.push(`message:${label}:${++n}:${e.kind}`);
    }
    for (const [i, c] of this.carried.entries()) journal.push(`carried:${i + 1}:${c.op}`);
    return { journal, vault: [], r2: [...this.w.r2.objects.keys()] };
  }
}

/**
 * Turns: a `prompt` is Sam typing (`chat` A by default); events are `decide` (`choice` on the newest pending card of
 * `chat`, or card `index`), `clock` (`minutes`), `job` (a job's result waking chat `chat`) and `report` (the company's
 * agent answering `text` in chat `chat`'s newest open conversation).
 */
export function p19Harness(o: P19Options & { seed?: (w: P19Live) => Promise<void> }): TaskHarness<P19Live> {
  return {
    setup: async () => {
      const w = new P19Live(o);
      await w.chatId("A");
      await w.w.host(sam.email).memory.standingFiles();
      await o.seed?.(w);
      return w;
    },
    play: async (w: P19Live, turn: Turn) => {
      await playTurn(w, turn);
      const name = turn.kind === "event" ? `${turn.name}:${turn.payload?.chat ?? "A"}` : turn.kind === "prompt" ? `prompt:${turn.chat ?? "A"}` : turn.kind;
      w.marks.push({ turn: `${w.marks.length + 1}:${name}`, carried: w.carried.length });
    },
  };
}

async function playTurn(w: P19Live, turn: Turn): Promise<void> {
      if (turn.kind === "prompt") return w.type(turn.chat ?? "A", turn.text);
      if (turn.kind !== "event") throw new Error(`P19_TURN_UNSUPPORTED: ${turn.kind}`);
      const p = turn.payload ?? {};
      switch (turn.name) {
        case "decide":
          return w.decide(p.chat ?? "A", (p.choice ?? "once") as "once" | "deny" | "always", p.index === undefined ? undefined : Number(p.index));
        case "clock":
          w.w.clock.now += Number(p.minutes ?? 0) * 60_000;
          return;
        case "job":
          return w.jobWake(p.chat ?? "A");
        case "report":
          return w.report(p.chat ?? "A", p.text ?? "");
        default:
          throw new Error(`P19_EVENT_UNKNOWN: ${turn.name}`);
      }
}

/** A tool call the scripted model makes, and the namespace load before it. */
export const load = (ns: string): FakeStep => ({ toolCall: { name: "tool_search", arguments: { load: [ns] } } });
export const call = (name: string, args: Record<string, unknown> = {}): FakeStep => ({ toolCall: { name, arguments: args } });
export const say = (text: string): FakeStep => ({ text });
/** A call whose arguments read ids (a conversation, a held message) from what the model was last given. */
export const callWith = (name: string, args: (ids: { talk: string; held: string }) => Record<string, unknown>): FakeStep => ({
  fromRequest: (r) => {
    const body = JSON.stringify(r.inputs.messages);
    return call(name, args({ talk: [...body.matchAll(/talk-[\w-]+/g)].at(-1)?.[0] ?? "talk-none", held: [...body.matchAll(/held-[0-9a-f]{8}/g)].at(-1)?.[0] ?? "held-none" }));
  },
});
