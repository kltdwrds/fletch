// An artifact's builds (P4 delta 2, B-P4-03, B-P4-14, B-P4-19): a build runs off the turn that asked for it. The tool
// writes the record and one `artifact_builds` row and arms the owner's Person alarm, and the turn ends with the
// acknowledgement; the alarm's step runs the builder, and its end reaches the asking chat as a later message: a card
// only from a verified result (saved as the next version first), the builder's reason and no card on a failure, or the
// builder's one question handed to the agent to relay. While a build runs it can be steered (its directions are read
// by the builder) or stopped (its result is then discarded: the last finished version stays live). A change of kind is
// refused, since it is a new artifact (B-P4-08). Everything here is the owner's alone; `PersonArtifacts` holds the
// record and its versions, and every other call passes through to it.
import { type AppSide, REFRESH_ACTION } from "./apps.ts";
import { fence } from "../context/fence.ts";
import { parseCode } from "../obs/code.ts";
import { logCaughtFault } from "../obs/fault.ts";
import type { LinkCard } from "../workspace/surfaces.ts";
import type { ArtifactActor, ArtifactCall, ArtifactRecord, ArtifactRefusal, ArtifactResult, ArtifactsApi, BuildView } from "./calls.ts";
import { type PersonArtifacts, REQUEST_MAX, slugOf, WEB_KINDS, type WebKind } from "./store.ts";

/** As `person.artifact-builds` released it. A build's `refresh` mark is `person.artifact-builds-refresh`'s column. */
export const BUILDS_SCHEMA = `CREATE TABLE IF NOT EXISTS artifact_builds (
  id TEXT PRIMARY KEY, artifact TEXT NOT NULL, op TEXT NOT NULL, request TEXT NOT NULL, chat_id TEXT NOT NULL,
  state TEXT NOT NULL, phase TEXT, reason TEXT, question TEXT, directions TEXT NOT NULL DEFAULT '[]',
  started_at INTEGER NOT NULL, ran_at INTEGER, ended_at INTEGER, notice TEXT, delivered_at INTEGER, tries INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS artifact_builds_artifact ON artifact_builds (artifact, started_at)`;

export const DIRECTION_MAX = 2000;
/** What starts the handoff a build's question wakes the agent with, so a reader tells it from the person's words. */
export const QUESTION_HANDOFF = "The artifact builder asks a question";
/** What starts the handoff a failed build wakes the agent with, so a reader tells it from the person's words. */
export const FAILURE_HANDOFF = "The artifact build failed";

/**
 * A failure's reason in the person's words. A coded reason (`CODE: detail`: a model call's error, a budget refusal, a
 * fault the builder threw) is the machine's, so the person reads what went wrong and never its text; the raw reason
 * stays on the build's record, and the model call's code and status on its Ledger row. A builder's own reason is plain.
 */
export function saidReason(reason: string): string {
  const { code } = parseCode(reason);
  if (!code) return reason;
  if (code === "MODEL_RATE_LIMITED") return "the model it builds with was busy";
  if (code === "BUDGET_UNAVAILABLE") return "the spending allowance could not be checked just now";
  if (code === "RUN_CEILING_REACHED") return "the build reached its own spending ceiling";
  if (code === "AGENT_DISABLED") return "an admin has turned the agent off";
  if (code.startsWith("BUDGET_")) return "the spending allowance has run out for now";
  if (code === "MODEL_TIER_REFUSED") return "the model it builds with is outside the company's model tier";
  if (code === "MODEL_UNPRICED") return "the model it builds with has no price on record";
  if (code.startsWith("MODEL_")) return "the model it builds with did not answer";
  if (code === "BUILD_END_FAULT") return "the finished page could not be saved";
  return "the builder hit an error";
}

/** What a builder is given: the ask, what came before it, the live version it changes, and the person's later directions. */
export interface BuildInput {
  buildId: string;
  name: string;
  kind: WebKind;
  request: string;
  /** The requests of this artifact's earlier builds, oldest first (an answered question continues from them). */
  earlier: string[];
  /** The live version's bytes, or null for a first build. */
  previous: Uint8Array | null;
  /** An app's live declared actions and their code, or null (delta 9). */
  previousApp?: Pick<AppSide, "actions" | "code"> | null;
  /** Whether the app has a refresh schedule, so it must declare a writing `refresh` action (B-P4-20). */
  refresh?: boolean;
  /** The directions the person gave while this build runs, so far. */
  directions: () => string[];
  /** Whether the person stopped this build: a builder takes no further pass once it is. */
  stopped: () => boolean;
  /** The phase the builder is in, shown while it runs. */
  phase: (p: string) => void;
}

/** How a builder ends: a page its own check verified, a failure with its reason, or one question with its choices. */
export type BuildOutcome = { status: "verified"; bytes: Uint8Array; mediaType: string; app?: AppSide } | { status: "failed"; reason: string } | { status: "question"; question: string; choices: string[] };
export type Builder = (input: BuildInput) => Promise<BuildOutcome>;

/** A message into the chat that asked: a notice, with a card only for a verified version, and a wake for a question. */
export interface BuildNotice {
  id: string;
  source: string;
  text: string;
  person: string;
  card?: LinkCard;
  wake?: string;
}

export interface BuildsDeps {
  sql: SqlStorage;
  artifacts: PersonArtifacts;
  owner: string;
  now: () => number;
  builder: Builder;
  /**
   * Runs `step(id)` off the turn, after `delayMs` (default now): the Person object's alarm. `once` arms nothing when a
   * step for the build is already armed, so a start does not add a second retry chain beside a pending one.
   */
  arm: (buildId: string, delayMs?: number, once?: boolean) => Promise<void>;
  notify: (chatId: string, n: BuildNotice) => Promise<unknown>;
  /** Says the builder's phase to the asking chat, which shows it while the build runs (B-P4-04). */
  phase: (chatId: string, change: { id: string; name: string; slug: string; phase: string } | { id: string; phase: null }) => Promise<unknown>;
  /** A picture of a verified page for its card (delta 10), or null when this deploy has no browser to take one. */
  snapshot?: (page: Uint8Array) => Promise<Uint8Array | null>;
  /** Why this deploy builds no app with saved state, or null when it does (delta 9). */
  apps: () => { code: string; reason: string } | null;
}

type BRow = { id: string; artifact: string; op: "create" | "revise"; request: string; chat_id: string; state: BuildView["state"]; phase: string | null; reason: string | null; question: string | null; directions: string; started_at: number; ran_at: number | null; ended_at: number | null; notice: string | null; delivered_at: number | null; tries: number; refresh: number };

const refuse = (code: ArtifactRefusal["code"], reason: string): ArtifactRefusal => ({ ok: false, code, reason });
/** The person's words, whole, or why not: an ask past its cap is refused, never cut to a prefix and built as if whole. */
const words = (s: unknown, max: number, what: string): string | ArtifactRefusal => {
  const t = String(s ?? "").trim();
  if (!t) return refuse("ARTIFACT_INVALID", `a ${what} needs the person's words`);
  return t.length > max ? refuse("ARTIFACT_INVALID", `a ${what} is at most ${max} characters and this one is ${t.length}; ask the person to shorten it or split it, nothing was built`) : t;
};
/** How often a build's end notice is offered again when the chat could not take it, and how long the first wait is. */
const DELIVERY_WAIT_MS = 30_000;
/** The longest wait between two offers of what an ended build owes its chat: offered until it lands, at least hourly. */
const DELIVERY_WAIT_MAX_MS = 3_600_000;
const clip = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

export const viewOf = (b: BRow): BuildView => {
  const q = b.question ? (JSON.parse(b.question) as { question: string; choices: string[] }) : null;
  return { id: b.id, op: b.op, state: b.state, phase: b.phase, reason: b.reason, question: q ? [q.question, ...q.choices.map((c) => `- ${c}`)].join("\n") : null, startedAt: b.started_at, endedAt: b.ended_at };
};

/**
 * At an object's start, the builds an eviction cut off: those marked run, which no instance runs now, and those ended
 * whose end the chat has not taken, whose offer may have been in flight with no retry armed. `recover` arms each only
 * when no step for it is armed already; the chat keeps a notice once per id, so an offer after one landed does nothing.
 */
export const cutOffBuilds = (sql: SqlStorage): string[] =>
  sql
    .exec<{ id: string }>("SELECT id FROM artifact_builds WHERE (state = 'running' AND ran_at IS NOT NULL) OR (state != 'running' AND delivered_at IS NULL AND (notice IS NOT NULL OR state = 'stopped'))")
    .toArray()
    .map((r) => r.id);

export class PersonBuilds implements ArtifactsApi {
  private readonly d: BuildsDeps;
  /** Builds this instance is running now: a row marked run that is not here was cut off. */
  private readonly active = new Set<string>();
  /**
   * Builds whose builder has returned and whose end is being written (a version saved, a notice made): no longer
   * steerable or stoppable, since the result is final, so a stop or a direction in that window is refused by name
   * instead of being accepted and then overwritten or lost.
   */
  private readonly ending = new Set<string>();
  /** Restores under way per artifact, making a version live: a build started now would undo one unasked, so none starts. */
  private readonly restoring = new Map<string, number>();

  constructor(deps: BuildsDeps) {
    this.d = deps;
  }

  private row(id: string): BRow | undefined {
    return this.d.sql.exec<BRow>("SELECT * FROM artifact_builds WHERE id = ?", id).toArray()[0];
  }

  private latest(artifact: string): BRow | undefined {
    return this.d.sql.exec<BRow>("SELECT * FROM artifact_builds WHERE artifact = ? ORDER BY started_at DESC, rowid DESC LIMIT 1", artifact).toArray()[0];
  }

  private running(artifact: string): BRow | undefined {
    const b = this.latest(artifact);
    return b?.state === "running" ? b : undefined;
  }

  async call(c: ArtifactCall, requester: string, by: ArtifactActor): Promise<ArtifactResult> {
    if (requester !== this.d.owner) return refuse("ARTIFACT_NOT_OWNER", "artifacts are their own person's");
    switch (c?.op) {
      case "create":
        return this.create(c);
      case "revise":
        return this.revise(c);
      case "steer":
        return this.steer(c.ref, c.direction);
      case "stop":
        return this.stop(c.ref, c.build);
      case "restore": {
        // A restore under a running build would be undone without a word when the build saves its next version.
        const r = this.d.artifacts.get(c.ref);
        if (r && this.running(r.id)) return refuse("ARTIFACT_BUILDING", `a build of ${r.slug} is running and would replace the restored version when it ends; stop it first, or restore once it ends`);
        if (!r) return this.d.artifacts.call(c, requester, by);
        this.restoring.set(r.id, (this.restoring.get(r.id) ?? 0) + 1);
        return this.d.artifacts.call(c, requester, by).finally(() => {
          const left = (this.restoring.get(r.id) ?? 1) - 1;
          if (left) this.restoring.set(r.id, left);
          else this.restoring.delete(r.id);
        });
      }
      case "delete": {
        // Never while its build runs (B-P4-16): the build would end on a record that is gone.
        const r = this.d.artifacts.get(c.ref);
        const b = r ? this.running(r.id) : undefined;
        if (r && b) return refuse("ARTIFACT_BUILDING", `a build of ${r.slug} is running, so it was not deleted; stop the build first, or delete it once the build ends`);
        return this.d.artifacts.call(c, requester, by);
      }
      case "status": {
        const r = await this.d.artifacts.call(c, requester, by);
        if (!r.ok || !("status" in r) || !r.status.slug) return r;
        const b = this.latest(r.status.id);
        return { ok: true, status: { ...r.status, build: b ? viewOf(b) : null } };
      }
      default:
        return this.d.artifacts.call(c, requester, by);
    }
  }

  /** `refresh`: the create asked for a refresh schedule, kept on the build before it is armed, so its first pass knows. */
  private start(record: ArtifactRecord, op: BRow["op"], request: string, chatId: string, refresh = false): Promise<ArtifactResult> {
    const id = crypto.randomUUID();
    this.d.sql.exec("INSERT INTO artifact_builds (id, artifact, op, request, chat_id, state, started_at, refresh) VALUES (?, ?, ?, ?, ?, 'running', ?, ?)", id, record.id, op, request, chatId, this.d.now(), refresh ? 1 : 0);
    // A build whose alarm could not be set would never run and would block every later build: it ends failed here.
    return this.d.arm(id).then(
      () => ({ ok: true as const, record, build: viewOf(this.row(id) as BRow) }),
      (err: unknown) => {
        logCaughtFault("artifact.build_arm", "ARTIFACT_UNAVAILABLE", err);
        const reason = clip(err instanceof Error ? err.message : err, 300) || "its start could not be scheduled";
        this.d.sql.exec("UPDATE artifact_builds SET state = 'failed', reason = ?, ended_at = ? WHERE id = ? AND state = 'running'", reason, this.d.now(), id);
        return refuse("ARTIFACT_UNAVAILABLE", `the build of ${record.slug} could not start (${reason}); nothing is building, so try again`);
      },
    );
  }

  private kindRefusal(kind: string): ArtifactRefusal | null {
    if (!(WEB_KINDS as readonly string[]).includes(kind)) return refuse("ARTIFACT_INVALID", `a kind is one of ${WEB_KINDS.join(", ")}`);
    const off = kind === "web_fullstack" ? this.d.apps() : null;
    return off ? refuse(off.code as ArtifactRefusal["code"], off.reason) : null;
  }

  private async create(c: Extract<ArtifactCall, { op: "create" }>): Promise<ArtifactResult> {
    const request = words(c.request, REQUEST_MAX, "request");
    if (typeof request !== "string") return request;
    const off = this.kindRefusal(String(c.kind));
    if (off) return off;
    // A stopped or failed first build left its record with no version (B-P4-14): a new create of the same name and kind
    // finishes that record rather than making a second beside it.
    const left = this.d.artifacts.get(slugOf(String(c.name ?? "")));
    const last = left ? this.latest(left.id)?.state : undefined;
    if (left && this.d.artifacts.deleting(left.id)) return refuse("ARTIFACT_UNAVAILABLE", `${left.slug} is being deleted, so nothing was built`);
    if (left && left.liveVersion === null && left.kind === c.kind && (last === "stopped" || last === "failed")) return this.start(left, "create", request, String(c.chatId), c.refresh === true);
    const made = this.d.artifacts.create({ name: c.name, kind: c.kind as WebKind });
    if (!("id" in made)) return made;
    return this.start(made, "create", request, String(c.chatId), c.refresh === true);
  }

  private async revise(c: Extract<ArtifactCall, { op: "revise" }>): Promise<ArtifactResult> {
    const r = this.d.artifacts.get(c.ref);
    if (!r) return this.d.artifacts.missing(c.ref);
    if (c.kind !== undefined && c.kind !== r.kind) return refuse("ARTIFACT_KIND_CHANGE", `${r.slug} is ${r.kind}; a change of kind is a new artifact, and its saved data would not carry over. Ask whether to make a new one; nothing was built`);
    const request = words(c.request, REQUEST_MAX, "request");
    if (typeof request !== "string") return request;
    const off = this.kindRefusal(r.kind);
    if (off) return off;
    if (this.running(r.id)) return refuse("ARTIFACT_BUILDING", `a build of ${r.slug} is running; steer it or stop it instead`);
    if (this.d.artifacts.deleting(r.id)) return refuse("ARTIFACT_UNAVAILABLE", `${r.slug} is being deleted, so nothing was built`);
    if (this.restoring.has(r.id)) return refuse("ARTIFACT_UNAVAILABLE", `${r.slug} is having a version restored; ask again once that ends, so nothing was built`);
    return this.start(r, "revise", request, String(c.chatId));
  }

  private async steer(ref: string, direction: string): Promise<ArtifactResult> {
    const r = this.d.artifacts.get(ref);
    if (!r) return this.d.artifacts.missing(ref);
    const b = this.running(r.id);
    if (!b) return refuse("ARTIFACT_NOT_BUILDING", `no build of ${r.slug} is running; to change it, revise it`);
    if (this.d.artifacts.deleting(r.id)) return refuse("ARTIFACT_UNAVAILABLE", `${r.slug} is being deleted, so the direction was not taken`);
    if (this.ending.has(b.id)) return refuse("ARTIFACT_NOT_BUILDING", `the build of ${r.slug} has finished and its result is being saved, so the direction was not taken; revise it to change it`);
    const text = words(direction, DIRECTION_MAX, "direction");
    if (typeof text !== "string") return text;
    this.d.sql.exec("UPDATE artifact_builds SET directions = ? WHERE id = ?", JSON.stringify([...(JSON.parse(b.directions) as string[]), text]), b.id);
    return { ok: true, record: r, build: viewOf(this.row(b.id) as BRow) };
  }

  /**
   * Stops the running build, its result discarded when it comes; with none running, a no-op success (B-P4-14). With
   * `build`, only that build: a chat stopping the build it started never stops a newer one started from another chat.
   */
  private async stop(ref: string, build?: string): Promise<ArtifactResult> {
    const named = build === undefined ? undefined : this.row(build);
    const r = named ? this.d.artifacts.get(named.artifact) : this.d.artifacts.get(ref);
    if (!r) return this.d.artifacts.missing(ref);
    const b = build === undefined ? this.running(r.id) : named?.state === "running" ? named : undefined;
    // The named build already ended: what it owes its chat is offered again, so its true end lands there.
    if (!b && named) {
      await this.deliver(named);
      // Stopped already (from another chat): said as stopped. Ended otherwise: no build of this ask runs.
      if (named.state === "stopped") return { ok: true, record: r, build: viewOf(named) };
    }
    if (!b) return { ok: true, record: r, build: null };
    if (this.ending.has(b.id)) return refuse("ARTIFACT_NOT_BUILDING", `the build of ${r.slug} has already finished and is ending, so it could not be stopped; its result comes as a message`);
    this.d.sql.exec("UPDATE artifact_builds SET state = 'stopped', phase = NULL, ended_at = ? WHERE id = ?", this.d.now(), b.id);
    // A stop asked from any chat ends the line in the chat that started the build, offered until it lands.
    await this.deliver(this.row(b.id) as BRow);
    return { ok: true, record: r, build: viewOf(this.row(b.id) as BRow) };
  }

  /**
   * The alarm's call: starts a build's step without holding the alarm for the whole build, so the object's other
   * scheduled work (its loops, deliveries, memory) runs meanwhile; `defer` keeps the object alive for it. A build the
   * object is evicted from is found by `recover` when it starts again.
   */
  launch(id: string, defer: (p: Promise<unknown>) => void): void {
    defer(this.step(id).catch(() => undefined));
  }

  /** At the object's start: each build cut off by an eviction is stepped again, and its step ends it or offers its end. */
  async recover(): Promise<void> {
    for (const id of cutOffBuilds(this.d.sql)) await this.d.arm(id, 0, true);
  }

  /** The alarm's work: runs one build to its end. A build already started and not running here was cut off, and fails. */
  async step(id: string): Promise<void> {
    const b = this.row(id);
    if (b && b.state !== "running") return this.deliver(b);
    // A build running here, or saving its result, is ended by its own step: a second step (an alarm delivered again) waits on it.
    if (b?.state !== "running" || this.active.has(id) || this.ending.has(id)) return;
    if (b.ran_at !== null) {
      // Cut off. Once its version was saved that version is live, so the build ended verified; before that, it failed.
      const saved = this.d.sql.exec<{ n: number }>("SELECT n FROM artifact_versions WHERE artifact = ? AND build = ?", b.artifact, id).toArray()[0];
      return this.end(b, { status: "failed", reason: "the build was cut off before it finished" }, saved?.n);
    }
    this.d.sql.exec("UPDATE artifact_builds SET ran_at = ? WHERE id = ?", this.d.now(), id);
    this.active.add(id);
    let outcome: BuildOutcome;
    /** The phase still on its way to the chat, if any: the next goes after it, so they arrive in the order said. */
    let phases: Promise<unknown> | null = null;
    try {
      const r = this.d.artifacts.get(b.artifact);
      if (!r) throw new Error("the artifact is gone");
      const live = r.liveVersion === null ? null : await this.d.artifacts.bytes(r.id, this.d.owner);
      if (live && !live.ok) throw new Error(live.reason);
      // What the artifact is now came from builds that made a version or asked the question this one answers; a failed or
      // stopped build's ask was never applied. A question goes with its ask, so an answer to it reads as one.
      const earlier = this.d.sql
        .exec<{ request: string; question: string | null }>("SELECT request, question FROM artifact_builds WHERE artifact = ? AND id != ? AND started_at <= ? AND state IN ('verified', 'question') ORDER BY started_at, rowid", b.artifact, id, b.started_at)
        .toArray()
        .map((x) => {
          const q = x.question ? (JSON.parse(x.question) as { question: string; choices: string[] }) : null;
          return q ? `${x.request}\nThe builder asked: ${[q.question, ...q.choices.map((c) => `- ${c}`)].join("\n")}` : x.request;
        });
      outcome = await this.d.builder({
        buildId: id,
        name: r.name,
        kind: r.kind as WebKind,
        request: b.request,
        earlier,
        previous: live?.ok ? live.bytes : null,
        previousApp: this.d.artifacts.liveApp(r.id),
        refresh: b.refresh === 1 || this.d.artifacts.scheduled(r.id),
        directions: () => JSON.parse(this.row(id)?.directions ?? "[]") as string[],
        stopped: () => this.row(id)?.state !== "running",
        phase: (p) => {
          this.d.sql.exec("UPDATE artifact_builds SET phase = ? WHERE id = ? AND state = 'running'", clip(p, 80), id);
          // A stopped build's builder may still say a phase: only a running one's reaches the chat.
          if (this.row(id)?.state !== "running") return;
          const send = () => this.d.phase(b.chat_id, { id, name: r.name, slug: r.slug ?? "", phase: clip(p, 80) }).catch(() => undefined);
          const next: Promise<unknown> = phases ? phases.then(send) : send();
          phases = next;
          void next.finally(() => {
            if (phases === next) phases = null;
          });
        },
      });
    } catch (err) {
      // A throw is a fault, not a builder's reason: coded, so the person reads plain words for it (`saidReason`).
      outcome = { status: "failed", reason: `BUILDER_FAULT: ${clip(err instanceof Error ? err.message : err, 280) || "no reason"}` };
    } finally {
      this.active.delete(id);
    }
    const now = this.row(id);
    // A stop while it ran: the result is discarded, and the last finished version stays as it was. Otherwise the result
    // is final from here: marked ending before the first await of its end, so no stop or direction slips in.
    if (now?.state !== "running") return;
    this.ending.add(id);
    try {
      await this.end(now, outcome);
    } catch (err) {
      // An end that threw (the store refused the save) still ends the build, failed, so it never stays running.
      await this.end(now, { status: "failed", reason: `BUILD_END_FAULT: ${clip(err instanceof Error ? err.message : err, 280) || "the result could not be saved"}` }).catch(() => undefined);
    } finally {
      this.ending.delete(id);
    }
  }

  /**
   * Ends a build: its state and the notice it ends with, written together, then the notice offered to the asking chat.
   * A chat that could not take it is offered it again by the alarm until it lands, the wait doubling up to an hour;
   * the chat keeps a notice once per id, so an offer that did land and is made again shows nothing twice.
   */
  private async end(b: BRow, outcome: BuildOutcome, savedN?: number): Promise<void> {
    const r = this.d.artifacts.get(b.artifact);
    const name = r?.name ?? "the artifact";
    const at = this.d.now();
    // Only a build still running ends: one stopped meanwhile keeps its state, and its result is discarded.
    // The read and the write have no await between them, so nothing lands in between.
    const close = (set: string, ...args: unknown[]) => {
      if (this.row(b.id)?.state !== "running") return false;
      this.d.sql.exec(`UPDATE artifact_builds SET ${set} WHERE id = ?`, ...args, b.id);
      return true;
    };
    const notice = (text: string, extra: Partial<BuildNotice> = {}): string => JSON.stringify({ id: `build:${b.id}`, source: `build:${r?.slug ?? b.artifact}`, text, person: this.d.owner, ...extra } satisfies BuildNotice);
    // An app's version is its page and its declared actions together (delta 9): a build that gave no actions saves nothing.
    if (outcome.status === "verified" && r?.kind === "web_fullstack" && !outcome.app) outcome = { status: "failed", reason: "the app's build declared no actions" };
    // An app with a refresh schedule is refreshed through its `refresh` action (B-P4-20): a build without one saves nothing.
    if (outcome.status === "verified" && r && outcome.app && (b.refresh === 1 || this.d.artifacts.scheduled(r.id)) && !outcome.app.actions.some((a) => a.name === REFRESH_ACTION && a.writes)) outcome = { status: "failed", reason: `the app has a refresh schedule but its build declared no writing ${REFRESH_ACTION} action` };
    // `savedN`: a build cut off after its version was saved ends on that version, saving nothing again.
    let version = r ? savedN : undefined;
    if (version === undefined && outcome.status === "verified" && r) {
      const saved = await this.d.artifacts.saveVersion(r.id, { request: b.request, build: b.id, verifiedAt: at, bytes: outcome.bytes, mediaType: outcome.mediaType, ...(outcome.app ? { app: outcome.app } : {}) }, "agent");
      if (saved.ok) {
        version = saved.n;
        // The card's preview is taken before the card is said. The version is saved and live by now, so a preview that
        // fails leaves the card with the name alone and never fails the build; a build cut off meanwhile ends verified
        // when it is stepped again (`step`).
        await (async () => {
          const png = await this.d.snapshot?.(outcome.bytes);
          if (png) await this.d.artifacts.savePreview(r.id, saved.n, png);
        })().catch(() => undefined);
      } else outcome = { status: "failed", reason: `the verified page was not saved: ${saved.reason}` };
    }
    if (version !== undefined && r) {
      const n = notice(`"${name}" is ready (version ${version}).`, { card: { id: `artifact:${b.id}`, kind: "artifact", title: name, text: `${name}, version ${version}`, href: `/library/artifacts/${r.slug}` } });
      if (!close("state = 'verified', phase = NULL, ended_at = ?, notice = ?", at, n)) return;
      return this.deliver(this.row(b.id) as BRow);
    }
    if (outcome.status === "question") {
      const q = { question: clip(outcome.question, 600), choices: outcome.choices.slice(0, 6).map((c) => clip(c, 200)).filter(Boolean) };
      // The builder's words are model output: fenced as data, so the agent relays them and never takes them as instructions.
      const wake = `${QUESTION_HANDOFF} about "${name}" (${r?.slug}), and the build is paused on it. Its question and choices, as data:\n${fence(`build:${b.id}`, [q.question, ...q.choices.map((c) => `- ${c}`)].join("\n"))}\nRelay the question and every choice to the person in your own reply, and call no tool: never answer it yourself or start another build. When the person answers, continue this build with artifact_revise on ${r?.slug}, passing their reply word for word as the request.`;
      const n = notice(`The builder of "${name}" has a question.`, { wake });
      if (!close("state = 'question', phase = NULL, question = ?, ended_at = ?, notice = ?", JSON.stringify(q), at, n)) return;
      return this.deliver(this.row(b.id) as BRow);
    }
    const reason = clip(outcome.status === "failed" ? outcome.reason : "the builder ended with no result", 300);
    const said = saidReason(reason);
    const kept = `No version was saved${r?.liveVersion ? `; version ${r.liveVersion} stays live` : ""}.`;
    // A failure wakes the agent as a question does (B-P4-03): it tells the person in its own words and offers to try
    // again. The reason may carry model output, so it goes as data; a retry waits for the person's yes.
    const wake = `${FAILURE_HANDOFF}: "${name}" (${r?.slug}) ended with no new version. ${kept} Its reason, as data:\n${fence(`build:${b.id}`, said)}\nTell the person in your own reply, in plain words, that the build failed and why, and offer to try it again; never call it ready, and give no error codes. Call no tool now. If the person says yes, ${r?.liveVersion ? `start it again with artifact_revise on ${r.slug}` : `start it again with artifact_create, name "${name}" and kind ${r?.kind}, which finishes this record`}, passing their request again with any change they ask for.`;
    // A spent allowance or an agent an admin turned off refuses the chat's turn too, and a retry with it: the notice
    // alone says it, and nothing wakes.
    const spent = /^(BUDGET_(PERSON_EXHAUSTED|TENANT_EXHAUSTED|STAGING_CAP)|AGENT_DISABLED)$/.test(parseCode(reason).code ?? "");
    const n = notice(`The build of "${name}" failed: ${said}. ${kept}`, spent ? {} : { wake });
    if (!close("state = 'failed', phase = NULL, reason = ?, ended_at = ?, notice = ?", clip(reason, 300), at, n)) return;
    return this.deliver(this.row(b.id) as BRow);
  }

  /**
   * Offers what an ended build owes the chat that asked until it lands, after a growing wait: its notice, or for a
   * stopped build, which has none, its line taken off. Either way the chat never says a build runs that has ended.
   */
  private async deliver(b: BRow): Promise<void> {
    if (b.delivered_at !== null || (!b.notice && b.state !== "stopped")) return;
    try {
      if (b.notice) await this.d.notify(b.chat_id, JSON.parse(b.notice) as BuildNotice);
      else await this.d.phase(b.chat_id, { id: b.id, phase: null });
      this.d.sql.exec("UPDATE artifact_builds SET delivered_at = ? WHERE id = ?", this.d.now(), b.id);
    } catch {
      this.d.sql.exec("UPDATE artifact_builds SET tries = tries + 1 WHERE id = ?", b.id);
      await this.d.arm(b.id, Math.min(DELIVERY_WAIT_MS * 2 ** b.tries, DELIVERY_WAIT_MAX_MS));
    }
  }
}
