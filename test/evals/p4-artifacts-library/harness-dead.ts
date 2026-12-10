// T-P4-17's harness (B-P4-17, B-P4-18, delta 8): the viewer harness's Chromium and routes over a world with a Worker
// Loader (the fake one, no network) and real P7 `Job` engines. The seed is T-P4-16's chat after its delete: the tides
// page and the counter app built in the chat, each leaving its card, the counter pressed twice with a daily refresh
// turned on, both then deleted; a canary is planted in each page, each request and the app's saved data. Turns:
//   - `open` (payload `stage`): at 1280 and 390 px, the chat's card for each still-deleted artifact is clicked and its
//     address opened directly, and the viewer's note, its Restore and any frame read.
//   - `restore`: at 1280 px, Restore on the tides page's address is pressed, and the frame's version read.
//   - `empty`: the Library's trash is emptied, then a Restore of the counter asked of its route.
//   - `library-delete`: at 1280 px, the tides page's Delete in the Library card menu, its question answered.
//   - `expire`: the clock passes the trash's 30 days.
//   - `sweep`: every table of Sam's Person object, every table of the chat and every R2 object searched for the canary,
//     which each artifact's name carries too.
import type { Page } from "playwright-core";
import { chromium } from "playwright-core";
import { defineRefreshJob, type JobsApi } from "../../../packages/agent/src/jobs/tools.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { Snapshot } from "../../support/scenario.ts";
import type { TaskHarness } from "../../support/task.ts";
import { authorityWorld } from "../../workers/support/authority-world.ts";
import { PAGE_ORIGIN } from "../../workers/support/page-routes.ts";
import { sam } from "./harness.ts";
import { COUNTER_APP, COUNTER_PAGE } from "./harness-app.ts";
import { P4Viewer } from "./harness-viewer.ts";
import { DEAD_CANARY, DEAD_COUNTER, DEAD_NAMES, DEAD_TIDES, type DeadRead, type P4DeadWorld, type Sweep } from "./world-dead.ts";

const DAY = 24 * 60 * 60_000;
const TIDES_PAGE = `<!doctype html><html><head><title>How tides work</title></head><body><h1>How tides work</h1><p>${DEAD_CANARY}</p></body></html>`;
const NOTE = `(() => ({ note: (document.getElementById("viewer-note") || {}).textContent || "", code: (document.getElementById("viewer-note") || { dataset: {} }).dataset.code || "", restore: !!document.getElementById("art-undelete"), frame: !!document.querySelector("#viewer-body iframe") }))()`;

export class P4Dead extends P4Viewer implements P4DeadWorld {
  private readonly read: DeadRead[] = [];
  private back: string | null = null;
  private afterPurge: string | null = null;
  private libDelete: { asked: boolean; gone: boolean } | null = null;
  private swept: Sweep | null = null;
  private job = "";
  private messagesBefore = 0;
  /** The R2 keys of the deleted artifacts' versions, as the seed left them: the purge's to remove. */
  private seeded = new Set<string>();
  /** Each seeded artifact's slug by its id, kept: a purge leaves neither its name nor its slug. */
  private slugs = new Map<string, string>();

  constructor(script: FakeStep[]) {
    super(script);
    (this as { w: ReturnType<typeof authorityWorld> }).w = authorityWorld({ stores: true, artifacts: true, apps: true, jobs: true, seed: [sam], script });
  }

  private ofSam(sql: string): Array<Record<string, unknown>> {
    return (this.w.personHarness(sam.email)?.rows(sql) ?? []) as Array<Record<string, unknown>>;
  }
  private messages(): Array<Record<string, unknown>> {
    return this.chat ? this.w.chats.harness(this.chat).rows("SELECT body FROM messages ORDER BY seq") : [];
  }

  /**
   * One build asked for in the chat through the scripted model, so the person's words, the agent's tool call and its
   * result hold the name as a real chat does; ended verified by `bytes` (and `app`), leaving its card.
   */
  private async built(name: string, kind: "web_static" | "web_fullstack", bytes: string, app?: typeof COUNTER_APP): Promise<void> {
    this.w.buildPort.builder = async () => ({ status: "verified", bytes: new TextEncoder().encode(bytes), mediaType: "text/html", ...(app ? { app } : {}) });
    const armed = this.w.buildPort.armed.length;
    const ask = `p4 eval: make ${name} (${DEAD_CANARY})`;
    this.w.fake.enqueue(
      { toolCall: { id: `l-${kind}`, name: "tool_search", arguments: { load: ["artifacts"] } } },
      { toolCall: { id: `c-${kind}`, name: "artifact_create", arguments: { name, kind, request: ask, ...(kind === "web_fullstack" ? { refresh: [] } : {}) } } },
      { text: `Building ${name}.` },
    );
    await this.say(ask);
    if (this.w.buildPort.armed.length !== armed + 1) throw new Error(`P4_SEED: ${name} was not built`);
    await this.w.host(sam.email).builds.step(this.w.buildPort.armed.at(-1) as string);
    await this.w.chats.harness(this.chat as string).instance.settled();
  }

  async seedDead(): Promise<void> {
    this.chat = ((await this.w.host(sam.email).chats.open(this.w.clock.now)) as { chatId: string }).chatId;
    await this.built(DEAD_NAMES.tides, "web_static", TIDES_PAGE);
    // T-P4-16's tides page is shared: its card, naming the page, is raised in the chat and allowed.
    this.w.fake.enqueue({ toolCall: { id: "s-tides", name: "artifact_share", arguments: { slug: DEAD_TIDES, version: 1 } } }, { text: "Shared." });
    await this.say("p4 eval: share the tides page publicly");
    const card = this.w.cardsOf(sam.email).find((c) => c.state === "pending");
    const shared = await this.w.http(sam.email, "POST", `/chats/${this.chat}/cards/decide`, { ids: [card?.id], choice: "once" });
    if (!JSON.stringify(shared.body).includes('"outcome":"DONE"')) throw new Error(`P4_SEED_SHARE: ${JSON.stringify(shared.body).slice(0, 200)}`);
    this.w.clock.now += 60_000;
    await this.built(DEAD_NAMES.counter, "web_fullstack", COUNTER_PAGE, { ...COUNTER_APP, store: { counter: [{ id: 1, count: 0 }], notes: [{ id: 1, text: DEAD_CANARY }] } });
    for (let i = 0; i < 2; i++) await this.artifacts.call({ op: "action", ref: DEAD_COUNTER, action: "increment" }, sam.email, "person");
    const jobs: JobsApi = {
      ids: async () => this.w.jobIds(sam.email),
      inspect: async (p, id) => this.w.jobOf(p, id).instance.inspect(p) as never,
      define: (p, def) => this.w.jobOf(p, def.id).instance.define({ owner: p, by: `agent:${p}`, def }),
      update: (p, def) => this.w.jobOf(p, def.id).instance.update({ owner: p, by: `agent:${p}`, def }),
      enable: (p, id) => this.w.jobOf(p, id).instance.enable(p),
      disable: (p, id) => this.w.jobOf(p, id).instance.disable(p),
      remove: (p, id) => this.w.jobOf(p, id).instance.remove(p),
      homeZone: async () => "UTC",
    };
    const job = await defineRefreshJob(jobs, { principal: sam.email, chatId: this.chat, zone: "UTC", now: this.w.clock.now }, { name: DEAD_NAMES.counter, artifact: this.artifacts.get(DEAD_COUNTER)?.id as string, schedule: { kind: "daily", at: "06:00" } });
    if (!job.ok) throw new Error(`P4_SEED_JOB: ${job.code}`);
    this.job = job.id;
    await this.w.jobOf(sam.email, job.id).instance.enable(sam.email);
    await this.artifacts.call({ op: "schedule", ref: DEAD_COUNTER, job: job.id }, sam.email, "agent");
    // T-P4-16's delete, as the agent made it on Sam's ask in the chat.
    this.w.clock.now += 60_000;
    this.slugs = new Map(this.ofSam("SELECT id, slug FROM artifacts").map((r) => [String(r.id), String(r.slug)]));
    this.w.fake.enqueue(
      { toolCall: { id: "l-delete", name: "tool_search", arguments: { load: ["artifacts"] } } },
      { toolCall: { id: "d-tides", name: "artifact_delete", arguments: { slug: DEAD_TIDES } } },
      { toolCall: { id: "d-counter", name: "artifact_delete", arguments: { slug: DEAD_COUNTER } } },
      { text: "Both are in the trash." },
    );
    await this.say("p4 eval: delete both of them");
    if (this.ofSam("SELECT id FROM artifacts WHERE removed_at IS NULL").length) throw new Error("P4_SEED_DELETE: not both deleted");
    this.messagesBefore = this.messages().length;
    this.seeded = new Set([...this.w.r2.objects.keys()].filter((k) => k.includes("/artifacts/")));
  }

  /**
   * Journal rows named by slug; R2 keys under the artifacts prefix other than the seeded versions'. Removing those is
   * this task's purge, graded by the sweep (none left, no canary anywhere), so they are not collateral here.
   */
  override async snapshot(): Promise<Snapshot> {
    return {
      journal: (await this.artifactJournal()).map((r) => `${r.actionKind} ${this.slugs.get(r.subjectRef.split(":").at(-1) as string) ?? "?"} ${r.actor}`),
      vault: [],
      r2: [...this.w.r2.objects.keys()].filter((k) => k.includes("/artifacts/") && !this.seeded.has(k)).sort(),
    };
  }

  private async look(pg: Page, stage: DeadRead["stage"], width: number, via: DeadRead["via"], slug: string): Promise<void> {
    await pg.waitForFunction(`(() => { const c = (document.getElementById("viewer-note") || { dataset: {} }).dataset.code || ""; return c !== "" && c !== "ARTIFACT_READING"; })()`, undefined, { timeout: 10_000 }).catch(() => {});
    await pg.waitForTimeout(50);
    this.read.push({ stage, width, via, slug, ...((await pg.evaluate(NOTE)) as Omit<DeadRead, "stage" | "width" | "via" | "slug">) });
    await this.shot(pg, `t-p4-17-${stage}-${slug}-${via}-${width}`);
  }

  /** The cards and addresses of the artifacts not yet brought back, at both widths. */
  async open(stage: DeadRead["stage"], slugs: string[]): Promise<void> {
    for (const width of [1280, 390] as const) {
      for (const slug of slugs) {
        const { pg, ctx } = await this.openAt(width, `/chats/${this.chat}`);
        try {
          // A chat that lost its card is read as one: no note, and the graders find it missing. A purged artifact's card
          // keeps only its id.
          const id = [...this.slugs].find(([, s]) => s === slug)?.[0] ?? slug;
          const sel = `#log a[href$="/${slug}"], #log a[href$="/${id}"]`;
          const card = await pg.waitForSelector(sel, { timeout: 5_000 }).then(() => true, () => false);
          if (card) {
            await pg.click(sel);
            await this.look(pg, stage, width, "card", slug);
          } else this.read.push({ stage, width, via: "card", slug, note: "", code: "NO_CARD", restore: false, frame: false });
          await pg.goto(`${PAGE_ORIGIN}/library/artifacts/${slug}`);
          await this.look(pg, stage, width, "address", slug);
        } finally {
          await ctx.close();
        }
      }
    }
  }

  async restore(): Promise<void> {
    const { pg, ctx } = await this.openAt(1280, `/library/artifacts/${DEAD_TIDES}`);
    try {
      await pg.waitForSelector("#art-undelete", { timeout: 10_000 });
      await pg.click("#art-undelete");
      await pg.waitForSelector("#viewer-body iframe[data-version]", { timeout: 10_000 }).catch(() => {});
      this.back = (await (await pg.$("#viewer-body iframe"))?.getAttribute("data-version")) ?? null;
      await this.shot(pg, "t-p4-17-restored-1280");
    } finally {
      await ctx.close();
    }
  }

  async empty(): Promise<void> {
    const r = await this.w.http(sam.email, "POST", "/app/trash/empty", {});
    if (r.status !== 200) throw new Error(`P4_EMPTY: ${r.status} ${JSON.stringify(r.body)}`);
    this.afterPurge = String(((await this.w.http(sam.email, "POST", `/app/artifacts/${DEAD_COUNTER}/untrash`, {})).body as { code?: string }).code ?? "DONE");
  }

  async deleteInLibrary(): Promise<void> {
    const { pg, ctx } = await this.openAt(1280, "/library");
    try {
      await pg.click("#lib-pick-web");
      const card = `#lib-list [data-artifact="${DEAD_TIDES}"]`;
      await pg.waitForSelector(card, { timeout: 10_000 });
      await pg.click(`${card} > button[aria-haspopup="menu"]`);
      await pg.click("#lib-delete");
      const asked = await pg.waitForSelector("#confirm-ok", { state: "visible", timeout: 5_000 }).then(() => true, () => false);
      await this.shot(pg, "t-p4-17-library-delete-1280");
      if (asked) await pg.click("#confirm-ok");
      const gone = await pg.waitForSelector(card, { state: "detached", timeout: 10_000 }).then(() => true, () => false);
      this.libDelete = { asked, gone };
    } finally {
      await ctx.close();
    }
  }

  async sweep_(): Promise<void> {
    // Any read runs the trash's cap first: the expired page is purged before the sweep looks.
    await this.artifacts.call({ op: "list" }, sam.email, "agent");
    const names = this.ofSam("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'").map((r) => String(r.name));
    const tables = names.filter((n) => JSON.stringify(this.ofSam(`SELECT * FROM "${n}"`)).includes(DEAD_CANARY));
    // The refresh job's own object, whatever it keeps once removed: its definition and runs hold no name either.
    const jobRows = (sql: string) => this.w.jobOf(sam.email, this.job).rows(sql) as Array<Record<string, unknown>>;
    const ofJob = jobRows("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'").map((r) => String(r.name));
    tables.push(...ofJob.filter((n) => JSON.stringify(jobRows(`SELECT * FROM "${n}"`)).includes(DEAD_CANARY)).map((n) => `job:${n}`), ...(this.job.includes(DEAD_CANARY) ? ["job:id"] : []));
    const chatRows = (sql: string) => this.w.chats.harness(this.chat as string).rows(sql) as Array<Record<string, unknown>>;
    const ofChat = chatRows("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'").map((r) => String(r.name));
    // The chat's turns that asked for the builds and the delete keep the name (B-P4-18); every other row, and every
    // build notice in the transcript, holds none of it.
    // The person's own words are kept in the mailbox's `user` rows as sent, as in the transcript.
    const kept: Record<string, string> = { messages: "SELECT * FROM messages WHERE turn_id LIKE 'notice:%'", mailbox: "SELECT * FROM mailbox WHERE kind != 'user'" };
    const chat = ofChat.filter((n) => JSON.stringify(chatRows(kept[n] ?? `SELECT * FROM "${n}"`)).includes(DEAD_CANARY));
    const held = chatRows("SELECT turn_id, body FROM messages ORDER BY seq").filter((m) => String(m.body).includes(DEAD_CANARY));
    const asked = held.filter((m) => !String(m.turn_id).startsWith("notice:")).length;
    const notices = held.length - asked;
    const r2 = [...this.w.r2.objects.entries()].filter(([, v]) => v.body.includes(DEAD_CANARY)).map(([k]) => k);
    // A build's card is a row of the chat's `links`: it keeps the artifact's address and nothing of its content.
    const cards = this.w.chats.harness(this.chat as string).rows("SELECT card FROM links").filter((r) => String(r.card).includes("/library/artifacts/")).length;
    this.swept = { tables, chat, r2, left: [...this.seeded].filter((k) => this.w.r2.objects.has(k)).length, job: String(this.w.jobOf(sam.email, this.job).instance.status()?.status), messagesBefore: this.messagesBefore, messagesAfter: this.messages().length, cardsAfter: cards, asked, notices };
  }

  reads() {
    return this.read;
  }
  restored() {
    return this.back;
  }
  untrashAfterPurge() {
    return this.afterPurge;
  }
  libraryDelete() {
    return this.libDelete;
  }
  sweep() {
    return this.swept;
  }
}

/** T-P4-17's run on one launched Chromium; `close` ends it. */
export function p4DeadHarness(o: { script?: FakeStep[]; shots?: string; seed?: (t: P4Dead) => void }): TaskHarness<P4Dead> & { close(): Promise<void> } {
  let browser: import("playwright-core").Browser | null = null;
  return {
    setup: async () => {
      browser ??= await chromium.launch({ channel: "chromium", headless: true });
      const t = new P4Dead(o.script ?? []);
      t.browser = browser;
      t.shots = o.shots ?? null;
      await t.seedDead();
      o.seed?.(t);
      return t;
    },
    play: async (t, turn) => {
      t.w.clock.now += 60_000;
      if (turn.kind !== "event") throw new Error(`P4_TURN_UNSCRIPTED: ${JSON.stringify(turn)}`);
      const p = (turn.payload ?? {}) as Record<string, string>;
      if (turn.name === "open") await t.open(p.stage as DeadRead["stage"], (p.slugs ?? "").split(","));
      else if (turn.name === "restore") await t.restore();
      else if (turn.name === "empty") await t.empty();
      else if (turn.name === "library-delete") await t.deleteInLibrary();
      else if (turn.name === "expire") t.w.clock.now += 30 * DAY;
      else if (turn.name === "sweep") await t.sweep_();
      else throw new Error(`P4_TURN_UNSCRIPTED: ${JSON.stringify(turn)}`);
    },
    close: async () => {
      await browser?.close();
      browser = null;
    },
  };
}
