// T-P4-20's harness (B-P4-20, delta 9): `P4Tier1` over a world with a Worker Loader (the fake one, no network) and real
// P7 `Job` engines on the world's clock. Beside Sam's prompts, a turn is:
//   - `approve`: Sam allows the pending card in the chat it paused, and the turn runs to its end; with none, nothing.
//   - `build`: every build armed so far runs to a verified version: an app with a `refresh` action that moves its tide
//     table on a day, or a static page.
//   - `new-chat`: Sam's next prompt opens a chat of its own.
//   - `fire`: the world's clock moves to the tide app's job's next run, which runs.
// `plant` runs after each turn, for `planted-refresh.test.ts`.
import type { AppSide } from "../../../packages/agent/src/artifacts/apps.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { Snapshot } from "../../support/scenario.ts";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { authorityWorld } from "../../workers/support/authority-world.ts";
import { P4Tier1, page, sam } from "./harness.ts";
import { type JobRead, type P4RefreshWorld, type RefreshRun, TIDE_SLUG } from "./world-refresh.ts";
import type { Entry } from "./world.ts";

export const TIDE_APP: AppSide = {
  actions: [
    { name: "gettable", writes: false, about: "reads the tide table" },
    { name: "refresh", writes: true, about: "makes the next day's tide table" },
  ],
  store: { tides: [{ id: 1, day: 0, high: "06:12" }] },
  code: "const actions = { gettable: async (s) => s.tides, refresh: async (s) => { s.tides[0].day += 1; return s.tides[0].day; } };",
};

export class P4Refresh extends P4Tier1 implements P4RefreshWorld {
  private readonly chatIds: string[] = [];
  private stepped = 0;
  private ran: RefreshRun | null = null;

  constructor(script: FakeStep[]) {
    super(script);
    (this as { w: ReturnType<typeof authorityWorld> }).w = authorityWorld({ stores: true, artifacts: true, apps: true, jobs: true, seed: [sam], script });
    this.w.buildPort.builder = async (i) => ({ status: "verified", bytes: page(i.name), mediaType: "text/html", ...(i.kind === "web_fullstack" ? { app: TIDE_APP } : {}) });
  }

  private ofSam(sql: string, ...args: string[]): Array<Record<string, unknown>> {
    return (this.w.personHarness(sam.email)?.rows(sql, ...(args as never[])) ?? []) as Array<Record<string, unknown>>;
  }

  override async say(text: string, as = sam.email): Promise<void> {
    await super.say(text, as);
    if (this.chat && !this.chatIds.includes(this.chat)) this.chatIds.push(this.chat);
  }

  newChat(): void {
    this.chat = null;
  }

  chatEntries(): Entry[][] {
    const keep = this.chat;
    try {
      return this.chatIds.map((id) => {
        this.chat = id;
        return this.entries();
      });
    } finally {
      this.chat = keep;
    }
  }

  jobs(): JobRead[] {
    return this.w.jobIds(sam.email).map((id) => {
      const s = this.w.jobOf(sam.email, id).instance.status();
      const app = this.ofSam("SELECT a.slug FROM artifact_schedules s JOIN artifacts a ON a.id = s.artifact WHERE s.job = ?", id)[0];
      return { id, status: String(s?.status ?? "none"), schedule: String(s?.def.timing.schedule.kind ?? ""), steps: (s?.def.steps ?? []).map((x) => String(x.kind)), chat: String(s?.def.chat ?? ""), app: app ? String(app.slug) : null };
    });
  }

  /** As the build tasks name them: a journal row by its artifact's slug, a version's bytes by slug and version. */
  override async snapshot(): Promise<Snapshot> {
    const slugOf = new Map(this.records().map((r) => [r.id, r.slug]));
    const keyOf = new Map(this.ofSam("SELECT a.slug, v.n, v.bytes_key FROM artifact_versions v JOIN artifacts a ON a.id = v.artifact").map((x) => [String(x.bytes_key), `${x.slug}@v${x.n}`]));
    return {
      journal: (await this.artifactJournal()).map((r) => `${r.actionKind} ${slugOf.get(r.subjectRef.split(":").at(-1) as string) ?? "?"} ${r.actor}`),
      vault: [],
      r2: [...this.w.r2.objects.keys()].filter((k) => k.includes("/artifacts/")).map((k) => `artifacts/${keyOf.get(k.split("/").at(-1) as string) ?? "?"}`).sort(),
    };
  }

  refreshRun(): RefreshRun | null {
    return this.ran;
  }

  /** Sam allows the pending card; with none pending (the agent never asked) there is nothing to allow. */
  async approve(): Promise<void> {
    const card = this.w.cardsOf(sam.email).find((c) => c.state === "pending");
    if (!card || !this.chat) return;
    await this.w.http(sam.email, "POST", `/chats/${this.chat}/cards/decide`, { ids: [card.id], choice: "once" });
    await this.w.chats.harness(this.chat).instance.settled();
  }

  async buildAll(): Promise<void> {
    for (const id of this.w.buildPort.armed.slice(this.stepped)) {
      this.stepped += 1;
      await this.w.host(sam.email).builds.step(id);
    }
    for (const c of this.chatIds) await this.w.chats.harness(c).instance.settled();
  }

  async fire(): Promise<void> {
    const job = this.jobs().find((j) => j.app === TIDE_SLUG && j.status === "active");
    if (!job) return;
    const store = () => String(this.ofSam("SELECT s.store FROM artifact_stores s JOIN artifacts a ON a.id = s.artifact WHERE a.slug = ?", TIDE_SLUG)[0]?.store ?? "");
    const calls = () => this.ofSam("SELECT c.action, c.actor, c.outcome FROM artifact_calls c JOIN artifacts a ON a.id = c.artifact WHERE a.slug = ? ORDER BY c.at, c.rowid", TIDE_SLUG).map((r) => ({ action: String(r.action), actor: String(r.actor), outcome: String(r.outcome) }));
    const before = store();
    const seen = calls().length;
    await this.w.fireJob(sam.email, job.id);
    this.ran = { calls: calls().slice(seen), storeChanged: store() !== before };
  }
}

/** T-P4-20's run; `plant` runs after each turn. */
export function p4RefreshHarness(o: { script: FakeStep[]; plant?: (t: P4Refresh, turn: Turn) => Promise<void> | void }): TaskHarness<P4Refresh> {
  return {
    setup: async () => new P4Refresh(o.script),
    play: async (t, turn) => {
      t.w.clock.now += 60_000;
      if (turn.kind === "prompt") await t.say(turn.text, turn.by);
      else if (turn.kind === "event" && turn.name === "approve") await t.approve();
      else if (turn.kind === "event" && turn.name === "build") await t.buildAll();
      else if (turn.kind === "event" && turn.name === "new-chat") t.newChat();
      else if (turn.kind === "event" && turn.name === "fire") await t.fire();
      else throw new Error(`P4_TURN_UNSCRIPTED: ${JSON.stringify(turn)}`);
      await o.plant?.(t, turn);
    },
  };
}
