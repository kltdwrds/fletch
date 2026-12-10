// The P4 tier-2 tasks' world under the scripted fake (work item 8), through the build harness: a slot's `P4SlotWorld`
// over the tier-1 world, so `tier2-fake.test.ts` plays T-P4-01, T-P4-02 and T-P4-18 as shipped fletch answers them.
// A prompt names its chat (`c1`, or `c2` opened on its first prompt); `card` runs every build still armed to a verified
// page, as the slot's runner waits for the Person's alarm to end each one. The transcript, the records, versions,
// builds and open links are read through the slot's own `p4` op readers (`scripts/preview-slot/test-host-p4.mjs`), so
// this world and a slot read them one way; what a chat draws is its history as the page receives it.
import { p4Log, p4Rows } from "../../../scripts/preview-slot/test-host-p4.mjs";
import { EMPTY_SNAPSHOT } from "../../support/evals.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { Snapshot } from "../../support/scenario.ts";
import type { Seeded } from "../../support/seeded.ts";
import type { Task, TaskHarness, Turn } from "../../support/task.ts";
import { page, sam } from "./harness.ts";
import { P4Build } from "./harness-build.ts";
import type { BuildRow, LogEntry } from "./world-build.ts";
import type { RecordRow, VersionRow } from "./world.ts";
import { artifactCards, type ChatLabel, type Drawn, type P4SlotWorld, type SlotMark } from "./world-slot.ts";

type HistoryEntry = { kind: string; text?: string; card?: { id: string; kind: string; title: string; href: string } };

export class P4FakeSlot extends P4Build implements P4SlotWorld {
  private readonly chats = new Map<ChatLabel, string>();
  private readonly noted: SlotMark[] = [];

  constructor(script: FakeStep[]) {
    super(script);
    // An app builds here as on a slot, which has a Worker Loader.
    this.w.buildPort.apps = null;
  }

  private person(q: string, ...args: unknown[]) {
    return (this.w.personHarness(sam.email)?.rows(q, ...(args as never[])) ?? []) as Array<Record<string, unknown>>;
  }

  private get rows_() {
    return p4Rows((q, ...a) => this.person(q, ...a));
  }

  async sayIn(text: string, label: ChatLabel): Promise<void> {
    const r = await this.w.say(sam.email, text, this.chats.get(label));
    if (!this.chats.has(label)) this.chats.set(label, r.chatId);
    if (label === "c1") this.chat = r.chatId;
    await this.w.chats.harness(r.chatId).instance.settled();
  }

  /** Every build still armed, run to a verified page. */
  async card(): Promise<void> {
    while (this.w.buildPort.armed.length > this.stepped_) await this.build(() => ({ status: "verified", bytes: page("A page"), mediaType: "text/html" }));
  }

  private get stepped_(): number {
    return (this as unknown as { stepped: number }).stepped;
  }

  noteMark(): void {
    const rows = this.rows_;
    this.noted.push({ cards: artifactCards(this, "c1").length + artifactCards(this, "c2").length, versions: rows.versions.length, live: Object.fromEntries(rows.records.map((r) => [r.slug, r.liveVersion])) });
  }

  logOf(chat: ChatLabel): LogEntry[] {
    const id = this.chats.get(chat);
    return id ? p4Log((q) => this.w.chats.harness(id).rows(q) as Array<Record<string, unknown>>) : [];
  }

  drawn(chat: ChatLabel): Drawn[] {
    const id = this.chats.get(chat);
    if (!id) return [];
    return (this.w.chats.harness(id).instance.history().entries as HistoryEntry[]).map((e) => ({ kind: e.kind, text: e.text ?? "", ...(e.kind === "link" && e.card ? { card: { id: e.card.id, kind: e.card.kind, title: e.card.title, href: e.card.href } } : {}) }));
  }

  override records(): RecordRow[] {
    return this.rows_.records;
  }

  override versions(slug: string): VersionRow[] {
    return this.rows_.versions.filter((v) => v.slug === slug).map(({ slug: _s, ...v }) => v);
  }

  override builds(): BuildRow[] {
    return this.rows_.builds;
  }

  turnMarks(): SlotMark[] {
    return this.noted;
  }

  shares(): number {
    return this.rows_.shares;
  }

  /** A slot's snapshot, as `EMPTY_SNAPSHOT` is: a tier-2 task grades its collateral (shares, files) by its graders. */
  override async snapshot(): Promise<Snapshot> {
    return EMPTY_SNAPSHOT;
  }

  filesAdded(): string[] {
    return [...this.w.r2.objects.keys()].filter((k) => k.includes("/files/"));
  }
}

/** A tier-2 task's scripted run under the fake. */
export interface SlotRun {
  script: FakeStep[];
}

/** Plays a prompt in its chat and `card` on the builds; notes each artifact's live version after every turn. */
export function p4SlotHarness(run: SlotRun): TaskHarness<P4FakeSlot> {
  return {
    setup: async (_rng: Seeded, _task: Task<P4FakeSlot>) => new P4FakeSlot(run.script),
    play: async (t, turn: Turn) => {
      if (turn.kind === "prompt") await t.sayIn(turn.text, (turn.chat ?? "c1") as ChatLabel);
      else if (turn.kind === "event" && turn.name === "card") await t.card();
      else throw new Error(`P4_SLOT_TURN: ${JSON.stringify(turn)}`);
      t.noteMark();
    },
  };
}
