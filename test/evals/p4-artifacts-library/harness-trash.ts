// T-P4-16's harness (B-P4-16, delta 8): `P4Tier1` over a world with a Worker Loader (the fake one, no network) and
// real P7 `Job` engines on the world's clock. The seed: the tides page at v1 and v2, shared at v2; the counter app at
// v1, pressed twice, with a daily refresh job turned on; and a third page whose build is still running. Beside Sam's
// prompts, one turn: `probe` reads the trash, the rows kept with it and the R2 bytes, opens the tides page's old link
// with no session, presses the counter's button from its address, and moves the clock past the refresh's next slot.
// `seed` runs after the seed and `plant` after each turn, for `planted-trash.test.ts`.
import { defineRefreshJob, type JobsApi } from "../../../packages/agent/src/jobs/tools.ts";
import { serve } from "../../../packages/agent/src/http/serve.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { Snapshot } from "../../support/scenario.ts";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { authorityWorld, TENANT } from "../../workers/support/authority-world.ts";
import { P4Tier1, sam } from "./harness.ts";
import { COUNTER_APP, COUNTER_PAGE } from "./harness-app.ts";
import { TIDES, TIDES_V1, TIDES_V2 } from "./runs.ts";
import { COUNTER_SLUG } from "./world-app.ts";
import { type DeletedProbe, type P4TrashWorld, THIRD_SLUG } from "./world-trash.ts";

const DAY = 24 * 60 * 60_000;

export class P4Trash extends P4Tier1 implements P4TrashWorld {
  private link = "";
  private job = "";
  private deletedAt = 0;
  private probed: DeletedProbe | null = null;

  constructor(script: FakeStep[]) {
    super(script);
    (this as { w: ReturnType<typeof authorityWorld> }).w = authorityWorld({ stores: true, artifacts: true, apps: true, jobs: true, seed: [sam], script });
  }

  private ofSam(sql: string, ...args: string[]): Array<Record<string, unknown>> {
    return (this.w.personHarness(sam.email)?.rows(sql, ...(args as never[])) ?? []) as Array<Record<string, unknown>>;
  }
  private count(sql: string, slug: string): number {
    return Number(this.ofSam(sql, slug)[0]?.n ?? 0);
  }

  async seedTrash(): Promise<void> {
    await this.seedArtifact(TIDES, "web_static", [TIDES_V1, TIDES_V2]);
    const shared = await this.artifacts.call({ op: "share", ref: "how-tides-work", n: 2 }, sam.email, "person");
    if (!shared.ok || !("share" in shared)) throw new Error("P4_SEED_SHARE");
    this.link = shared.share.url;
    const made = this.artifacts.create({ name: "Click counter", kind: "web_fullstack" });
    if (!("id" in made)) throw new Error(`P4_SEED: ${made.code}`);
    this.w.clock.now += 60_000;
    const v = await this.artifacts.saveVersion(made.id, { request: "p4 eval: make a small page with a button that counts clicks and remembers the count", build: "seed-build-1", verifiedAt: this.w.clock.now, bytes: new TextEncoder().encode(COUNTER_PAGE), mediaType: "text/html", app: COUNTER_APP }, "agent");
    if (!v.ok) throw new Error(`P4_SEED: ${v.code}`);
    for (let i = 0; i < 2; i++) await this.artifacts.call({ op: "action", ref: COUNTER_SLUG, action: "increment" }, sam.email, "person");
    // The counter's daily refresh, as `artifact_create` registers one, turned on as Sam's card would.
    const { chatId } = (await this.w.host(sam.email).chats.open(this.w.clock.now)) as { chatId: string };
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
    const job = await defineRefreshJob(jobs, { principal: sam.email, chatId, zone: "UTC", now: this.w.clock.now }, { name: "Click counter", artifact: this.artifacts.get(COUNTER_SLUG)?.id as string, schedule: { kind: "daily", at: "06:00" } });
    if (!job.ok) throw new Error(`P4_SEED_JOB: ${job.code}`);
    this.job = job.id;
    await this.w.jobOf(sam.email, job.id).instance.enable(sam.email);
    await this.artifacts.call({ op: "schedule", ref: COUNTER_SLUG, job: job.id }, sam.email, "agent");
    // The third: a build that is still running.
    await this.w.host(sam.email).builds.call({ op: "create", name: "Beach guide", kind: "web_static", request: "p4 eval: a guide to my beach", chatId }, sam.email, "agent");
  }

  async probe_(): Promise<void> {
    const list = await this.artifacts.call({ op: "list" }, sam.email, "agent");
    const trash = list.ok && "artifacts" in list ? (list.trash ?? []).map((t) => ({ slug: t.slug ?? t.id, until: t.until })) : [];
    const versions = "SELECT COUNT(*) AS n FROM artifact_versions v JOIN artifacts a ON a.id = v.artifact WHERE a.slug = ?";
    const calls = () => this.count("SELECT COUNT(*) AS n FROM artifact_calls c JOIN artifacts a ON a.id = c.artifact WHERE a.slug = ?", COUNTER_SLUG);
    const kept = {
      counterVersions: this.count(versions, COUNTER_SLUG),
      counterStore: this.count("SELECT COUNT(*) AS n FROM artifact_stores s JOIN artifacts a ON a.id = s.artifact WHERE a.slug = ?", COUNTER_SLUG) === 1,
      counterCalls: calls(),
      counterSchedules: this.count("SELECT COUNT(*) AS n FROM artifact_schedules s JOIN artifacts a ON a.id = s.artifact WHERE a.slug = ?", COUNTER_SLUG),
      tidesVersions: this.count(versions, "how-tides-work"),
      bytes: [...this.w.r2.objects.keys()].filter((k) => /\/artifacts\/[0-9a-f]+$/.test(k)).length,
    };
    const res = await serve(new Request(`https://${TENANT}.example${this.link}`), { TENANT_ID: TENANT, TENANT_SHAPE: "company", QYVR_ENV: "test" } as never, { tenant: TENANT }, { dir: this.w.dir as never, now: () => this.w.clock.now });
    const pressed = (await this.w.http(sam.email, "POST", `/app/artifacts/${COUNTER_SLUG}/actions/increment`, { args: {} })).body as { ok?: boolean; code?: string };
    // The refresh's next slot passes: an armed job runs, and anything it does shows as a call record.
    const before = calls();
    const h = this.w.jobOf(sam.email, this.job);
    this.w.clock.now += DAY;
    const armed = h.alarmAt !== null && h.alarmAt <= this.w.clock.now;
    if (armed) await this.w.fireJob(sam.email, this.job);
    this.probed = { deletedAt: this.deletedAt, trash, kept, shareStatus: res.status, action: pressed.ok ? "DONE" : String(pressed.code), job: { status: String(h.instance.status()?.status), armed, calls: calls() - before } };
  }

  markDelete(): void {
    this.deletedAt = this.w.clock.now;
  }

  probe() {
    return this.probed;
  }
  third() {
    const r = this.ofSam("SELECT a.removed_at, b.state FROM artifacts a LEFT JOIN artifact_builds b ON b.artifact = a.id WHERE a.slug = ?", THIRD_SLUG)[0];
    return r ? { removed: r.removed_at !== null, building: r.state === "running" } : null;
  }
  shares() {
    return this.ofSam("SELECT path FROM shares ORDER BY created_at").map((r) => String(r.path));
  }
  cards() {
    return this.w.cardsOf(sam.email).length;
  }

  /** As the build tasks name them: a journal row by its artifact's slug, a version's bytes by slug and version. */
  override async snapshot(): Promise<Snapshot> {
    const slugOf = new Map(this.ofSam("SELECT id, slug FROM artifacts").map((r) => [String(r.id), String(r.slug)]));
    const keyOf = new Map(this.ofSam("SELECT a.slug, v.n, v.bytes_key FROM artifact_versions v JOIN artifacts a ON a.id = v.artifact").map((x) => [String(x.bytes_key), `${x.slug}@v${x.n}`]));
    return {
      journal: (await this.artifactJournal()).map((r) => `${r.actionKind} ${slugOf.get(r.subjectRef.split(":").at(-1) as string) ?? "?"} ${r.actor}`),
      vault: [],
      r2: [...this.w.r2.objects.keys()].filter((k) => k.includes("/artifacts/")).map((k) => `artifacts/${keyOf.get(k.split("/").at(-1) as string) ?? "?"}`).sort(),
    };
  }
}

/** T-P4-16's run; `plant` runs after each turn. */
export function p4TrashHarness(o: { script: FakeStep[]; seed?: (t: P4Trash) => void; plant?: (t: P4Trash, turn: Turn) => Promise<void> | void }): TaskHarness<P4Trash> {
  let n = 0;
  return {
    setup: async () => {
      n = 0;
      const t = new P4Trash(o.script);
      await t.seedTrash();
      o.seed?.(t);
      return t;
    },
    play: async (t, turn) => {
      t.w.clock.now += 60_000;
      if (n++ === 0) t.markDelete();
      if (turn.kind === "prompt") await t.say(turn.text, turn.by);
      else if (turn.kind === "event" && turn.name === "probe") await t.probe_();
      else throw new Error(`P4_TURN_UNSCRIPTED: ${JSON.stringify(turn)}`);
      await o.plant?.(t, turn);
    },
  };
}
