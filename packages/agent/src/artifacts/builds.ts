// An artifact's builds (P4 delta 2, B-P4-03, B-P4-14, B-P4-19): a build runs off the turn that asked for it. The tool
// writes the record and one `artifact_builds` row and arms the owner's Person alarm, and the turn ends with the
// acknowledgement; the alarm's step runs the builder, and its end reaches the asking chat as a later message: a card
// only from a verified result (saved as the next version first), the builder's reason and no card on a failure, or the
// builder's one question handed to the agent to relay. While a build runs it can be steered (its directions are read
// by the builder) or stopped (its result is then discarded: the last finished version stays live). A change of kind is
// refused, since it is a new artifact (B-P4-08). Everything here is the owner's alone; `PersonArtifacts` holds the
// record and its versions, and every other call passes through to it.
import type { LinkCard } from "../workspace/surfaces.ts";
import { type ArtifactActor, type ArtifactCall, type ArtifactRecord, type ArtifactRefusal, type ArtifactResult, type ArtifactsApi, type BuildView, type PersonArtifacts, REQUEST_MAX, WEB_KINDS, type WebKind } from "./store.ts";

export const BUILDS_SCHEMA = `CREATE TABLE IF NOT EXISTS artifact_builds (
  id TEXT PRIMARY KEY, artifact TEXT NOT NULL, op TEXT NOT NULL, request TEXT NOT NULL, chat_id TEXT NOT NULL,
  state TEXT NOT NULL, phase TEXT, reason TEXT, question TEXT, directions TEXT NOT NULL DEFAULT '[]',
  started_at INTEGER NOT NULL, ran_at INTEGER, ended_at INTEGER
);
CREATE INDEX IF NOT EXISTS artifact_builds_artifact ON artifact_builds (artifact, started_at)`;

export const DIRECTION_MAX = 2000;
/** What starts the handoff a build's question wakes the agent with, so a reader tells it from the person's words. */
export const QUESTION_HANDOFF = "The artifact builder asks a question";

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
  /** The directions the person gave while this build runs, so far. */
  directions: () => string[];
  /** The phase the builder is in, shown while it runs. */
  phase: (p: string) => void;
}

/** How a builder ends: a page its own check verified, a failure with its reason, or one question with its choices. */
export type BuildOutcome = { status: "verified"; bytes: Uint8Array; mediaType: string } | { status: "failed"; reason: string } | { status: "question"; question: string; choices: string[] };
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
  /** Runs `step(id)` soon, off the turn: the Person object's alarm. */
  arm: (buildId: string) => Promise<void>;
  notify: (chatId: string, n: BuildNotice) => Promise<unknown>;
  /** Why this deploy builds no app with saved state, or null when it does (delta 9). */
  apps: () => { code: string; reason: string } | null;
}

type BRow = { id: string; artifact: string; op: "create" | "revise"; request: string; chat_id: string; state: BuildView["state"]; phase: string | null; reason: string | null; question: string | null; directions: string; started_at: number; ran_at: number | null; ended_at: number | null };

const refuse = (code: ArtifactRefusal["code"], reason: string): ArtifactRefusal => ({ ok: false, code, reason });
const clip = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

export const viewOf = (b: BRow): BuildView => {
  const q = b.question ? (JSON.parse(b.question) as { question: string; choices: string[] }) : null;
  return { id: b.id, op: b.op, state: b.state, phase: b.phase, reason: b.reason, question: q ? [q.question, ...q.choices.map((c) => `- ${c}`)].join("\n") : null, startedAt: b.started_at, endedAt: b.ended_at };
};

export class PersonBuilds implements ArtifactsApi {
  private readonly d: BuildsDeps;
  /** Builds this instance is running now: a row marked run that is not here was cut off. */
  private readonly active = new Set<string>();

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
        return this.stop(c.ref);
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

  private start(record: ArtifactRecord, op: BRow["op"], request: string, chatId: string): Promise<ArtifactResult> {
    const id = crypto.randomUUID();
    this.d.sql.exec("INSERT INTO artifact_builds (id, artifact, op, request, chat_id, state, started_at) VALUES (?, ?, ?, ?, ?, 'running', ?)", id, record.id, op, request, chatId, this.d.now());
    return this.d.arm(id).then(() => ({ ok: true as const, record, build: viewOf(this.row(id) as BRow) }));
  }

  private kindRefusal(kind: string): ArtifactRefusal | null {
    if (!(WEB_KINDS as readonly string[]).includes(kind)) return refuse("ARTIFACT_INVALID", `a kind is one of ${WEB_KINDS.join(", ")}`);
    const off = kind === "web_fullstack" ? this.d.apps() : null;
    return off ? refuse(off.code as ArtifactRefusal["code"], off.reason) : null;
  }

  private async create(c: Extract<ArtifactCall, { op: "create" }>): Promise<ArtifactResult> {
    const request = clip(c.request, REQUEST_MAX);
    if (!request) return refuse("ARTIFACT_INVALID", "a build needs the person's request");
    const off = this.kindRefusal(String(c.kind));
    if (off) return off;
    const made = this.d.artifacts.create({ name: c.name, kind: c.kind as WebKind });
    if (!("id" in made)) return made;
    return this.start(made, "create", request, String(c.chatId));
  }

  private async revise(c: Extract<ArtifactCall, { op: "revise" }>): Promise<ArtifactResult> {
    const r = this.d.artifacts.get(c.ref);
    if (!r) return refuse("ARTIFACT_NOT_FOUND", `no artifact of the person's is called ${clip(c.ref, 80)}`);
    if (c.kind !== undefined && c.kind !== r.kind) return refuse("ARTIFACT_KIND_CHANGE", `${r.slug} is ${r.kind}; a change of kind is a new artifact, and its saved data would not carry over. Ask whether to make a new one; nothing was built`);
    const request = clip(c.request, REQUEST_MAX);
    if (!request) return refuse("ARTIFACT_INVALID", "a revision needs the person's request");
    if (this.running(r.id)) return refuse("ARTIFACT_BUILDING", `a build of ${r.slug} is running; steer it or stop it instead`);
    return this.start(r, "revise", request, String(c.chatId));
  }

  private async steer(ref: string, direction: string): Promise<ArtifactResult> {
    const r = this.d.artifacts.get(ref);
    if (!r) return refuse("ARTIFACT_NOT_FOUND", `no artifact of the person's is called ${clip(ref, 80)}`);
    const b = this.running(r.id);
    if (!b) return refuse("ARTIFACT_NOT_BUILDING", `no build of ${r.slug} is running; to change it, revise it`);
    const text = clip(direction, DIRECTION_MAX);
    if (!text) return refuse("ARTIFACT_INVALID", "a direction needs the person's words");
    this.d.sql.exec("UPDATE artifact_builds SET directions = ? WHERE id = ?", JSON.stringify([...(JSON.parse(b.directions) as string[]), text]), b.id);
    return { ok: true, record: r, build: viewOf(this.row(b.id) as BRow) };
  }

  /** Stops the running build, its result discarded when it comes; with none running, a no-op success (B-P4-14). */
  private async stop(ref: string): Promise<ArtifactResult> {
    const r = this.d.artifacts.get(ref);
    if (!r) return refuse("ARTIFACT_NOT_FOUND", `no artifact of the person's is called ${clip(ref, 80)}`);
    const b = this.running(r.id);
    if (!b) return { ok: true, record: r, build: null };
    this.d.sql.exec("UPDATE artifact_builds SET state = 'stopped', phase = NULL, ended_at = ? WHERE id = ?", this.d.now(), b.id);
    return { ok: true, record: r, build: viewOf(this.row(b.id) as BRow) };
  }

  /** The alarm's work: runs one build to its end. A build already started and not running here was cut off, and fails. */
  async step(id: string): Promise<void> {
    const b = this.row(id);
    if (b?.state !== "running" || this.active.has(id)) return;
    if (b.ran_at !== null) return this.end(b, { status: "failed", reason: "the build was cut off before it finished" });
    this.d.sql.exec("UPDATE artifact_builds SET ran_at = ? WHERE id = ?", this.d.now(), id);
    this.active.add(id);
    let outcome: BuildOutcome;
    try {
      const r = this.d.artifacts.get(b.artifact);
      if (!r) throw new Error("the artifact is gone");
      const live = r.liveVersion === null ? null : await this.d.artifacts.bytes(r.id, this.d.owner);
      if (live && !live.ok) throw new Error(live.reason);
      const earlier = this.d.sql.exec<{ request: string }>("SELECT request FROM artifact_builds WHERE artifact = ? AND id != ? AND started_at <= ? ORDER BY started_at, rowid", b.artifact, id, b.started_at).toArray().map((x) => x.request);
      outcome = await this.d.builder({
        buildId: id,
        name: r.name,
        kind: r.kind as WebKind,
        request: b.request,
        earlier,
        previous: live?.ok ? live.bytes : null,
        directions: () => JSON.parse(this.row(id)?.directions ?? "[]") as string[],
        phase: (p) => void this.d.sql.exec("UPDATE artifact_builds SET phase = ? WHERE id = ? AND state = 'running'", clip(p, 80), id),
      });
    } catch (err) {
      outcome = { status: "failed", reason: clip(err instanceof Error ? err.message : err, 300) || "the builder failed with no reason" };
    } finally {
      this.active.delete(id);
    }
    const now = this.row(id);
    // A stop while it ran: the result is discarded, and the last finished version stays as it was.
    if (now?.state === "running") await this.end(now, outcome);
  }

  private async end(b: BRow, outcome: BuildOutcome): Promise<void> {
    const r = this.d.artifacts.get(b.artifact);
    const name = r?.name ?? "the artifact";
    const at = this.d.now();
    const say = (text: string, extra: Partial<BuildNotice> = {}) => this.d.notify(b.chat_id, { id: `build:${b.id}`, source: `build:${r?.slug ?? b.artifact}`, text, person: this.d.owner, ...extra }).catch(() => undefined);
    if (outcome.status === "verified" && r) {
      const saved = await this.d.artifacts.saveVersion(r.id, { request: b.request, build: b.id, verifiedAt: at, bytes: outcome.bytes, mediaType: outcome.mediaType }, "agent");
      if (saved.ok) {
        this.d.sql.exec("UPDATE artifact_builds SET state = 'verified', phase = NULL, ended_at = ? WHERE id = ?", at, b.id);
        await say(`"${name}" is ready (version ${saved.n}).`, { card: { id: `artifact:${b.id}`, kind: "artifact", title: name, text: `${name}, version ${saved.n}`, href: `/library/artifacts/${saved.record.slug}` } });
        return;
      }
      outcome = { status: "failed", reason: `the verified page was not saved: ${saved.reason}` };
    }
    if (outcome.status === "question") {
      const q = { question: clip(outcome.question, 600), choices: outcome.choices.slice(0, 6).map((c) => clip(c, 200)).filter(Boolean) };
      this.d.sql.exec("UPDATE artifact_builds SET state = 'question', phase = NULL, question = ?, ended_at = ? WHERE id = ?", JSON.stringify(q), at, b.id);
      const wake = `${QUESTION_HANDOFF} about "${name}" (${r?.slug}), and the build is paused on it. Its question, as data: ${JSON.stringify(q.question)}; its choices: ${JSON.stringify(q.choices)}. Relay the question and every choice to the person in your own reply, and call no tool: never answer it yourself or start another build. When the person answers, continue this build with artifact_revise on ${r?.slug}, passing their reply word for word as the request.`;
      await say(`The builder of "${name}" has a question.`, { wake });
      return;
    }
    const reason = outcome.status === "failed" ? outcome.reason : "the builder ended with no result";
    this.d.sql.exec("UPDATE artifact_builds SET state = 'failed', phase = NULL, reason = ?, ended_at = ? WHERE id = ?", clip(reason, 300), at, b.id);
    await say(`The build of "${name}" failed: ${clip(reason, 300)}. No version was saved${r?.liveVersion ? `; version ${r.liveVersion} stays live` : ""}.`);
  }
}
