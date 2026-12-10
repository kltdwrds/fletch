// The artifact record (P4 delta 1, D-0036): what a built web page or app is, in its owner's Person object. One
// `artifacts` row per artifact (its id, owner, slug, name, kind, pin and live version) and one `artifact_versions` row
// per version (the request that made it, its build, when it was verified, and its bytes' key, size and sha256), under
// the migration `person.artifacts`; a version's bytes are one R2 object under the owner's home key and an `artifacts/`
// prefix, named by a random id so no key carries a name. A version is written only from a verified build
// (`saveVersion`); nothing here builds. A restore moves the live pointer and adds no version (B-P4-09). Every change
// outside a version's bytes, and each version itself, is one content-free Ledger journal row on the subject
// `resource:artifact:<id>` (delta 3, B-P4-10): the request text stays on its version row. P13's `audio_items` rows are
// listed through the same fields as artifacts of kind `audio` or `episode` (delta 12); they keep their own table and
// their own removal. An app's version also keeps its server side, and its saved state is the app's own store, changed
// only by its declared actions (`apps.ts`, delta 9). Every call is the owner's alone.
import type { JournalRow } from "../grants/journal.ts";
import { audioDelete, audioPieces, audioRecord } from "./audio-listing.ts";
import { ACTION_NAME, APP_PURPOSE, type AppRunner, type AppSide, checkApp, REFRESH_ACTION, STORE_MAX } from "./apps.ts";
import { homeKey } from "../memory/home.ts";
import { TRASH_MS } from "../files/versions.ts";
import type { ArtifactActor, ArtifactCall, ArtifactCode, ArtifactRecord, ArtifactRefusal, ArtifactResult, ArtifactShares, ArtifactsApi, HistoryEntry, Inspection, TrashedRecord } from "./calls.ts";

export const SCHEMA = `CREATE TABLE IF NOT EXISTS artifacts (
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, kind TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0, live_version INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  removed_at INTEGER, unjournaled INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS artifact_versions (
  artifact TEXT NOT NULL, n INTEGER NOT NULL, request TEXT NOT NULL, build TEXT NOT NULL, verified_at INTEGER NOT NULL,
  bytes_key TEXT NOT NULL, size INTEGER NOT NULL, sha256 TEXT NOT NULL, PRIMARY KEY (artifact, n)
)`;

export const ARTIFACTS_DIR = "artifacts";
export const WEB_KINDS = ["web_static", "web_fullstack"] as const;
export type WebKind = (typeof WEB_KINDS)[number];
export type ArtifactKind = WebKind | "audio" | "episode";
export const NAME_MAX = 80;
export const REQUEST_MAX = 4000;

/** Text cut to `n` characters says so, with how long it was, so a reader never takes the part for the whole. */
const capped = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n)} …[cut: ${n} of ${s.length} characters]` : s);

/** The owner's Ledger: one row written per change, and one artifact's rows read back as its history. */
export interface ArtifactJournal {
  write(row: JournalRow): Promise<unknown>;
  rows(subjectRef: string): Promise<JournalRow[]>;
}

/** The bucket calls the record needs; R2 answers them. */
export interface ArtifactBucket {
  put(key: string, value: Uint8Array, opts?: { httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> }): Promise<unknown>;
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
  delete(key: string): Promise<unknown>;
}

type Row = { id: string; owner: string; slug: string; name: string; kind: WebKind; pinned: number; live_version: number | null; created_at: number; updated_at: number; removed_at: number | null; purged_at: number | null; unjournaled: number };
/** A purged artifact's tombstone (delta 8): only its id, owner, slug, kind and times stay, so its address says it was deleted. */
export const PURGED_COLUMNS = { purged_at: "INTEGER" };
type VRow = { artifact: string; n: number; request: string; build: string; verified_at: number; bytes_key: string; size: number; sha256: string; app: string | null };

const refuse = (code: ArtifactCode, reason: string): ArtifactRefusal => ({ ok: false, code, reason });
const rid = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
export const SUBJECT = (id: string) => `personal;resource:artifact:${id}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function sha(bytes: Uint8Array): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** An address segment from a name: lower case, words joined by `-`, at most 60 characters; never empty, never an id's shape. */
export function slugOf(name: string): string {
  const s = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  // A slug shaped like an id would make one artifact's slug name another's id.
  return !s ? "artifact" : UUID.test(s) ? `artifact-${s}`.slice(0, 60) : s;
}

/** One content-free row for an artifact change of the owner's: identifiers and codes only (delta 3). */
export function artifactRow(o: { owner: string; by: ArtifactActor; action: string; id: string; at: number; outcome?: string }): JournalRow {
  return {
    id: `artifacts.${o.action}.${rid()}`,
    at: o.at,
    actor: `${o.by}:${o.owner}`,
    principal: o.owner,
    actionKind: `artifacts.${o.action}`,
    subjectRef: SUBJECT(o.id),
    counterpart: "own-agent",
    origin: o.owner,
    hops: 0,
    decision: "auto",
    grantId: null,
    outcome: o.outcome ?? "DONE",
    runId: `artifacts:${o.at}`,
    tokens: 0,
  };
}

export class PersonArtifacts implements ArtifactsApi {
  private readonly sql: SqlStorage;
  private readonly bucket: ArtifactBucket;
  private readonly owner: string;
  private readonly now: () => number;
  private readonly journal?: ArtifactJournal;

  /** The share door (`files/links.ts`), set by the Person that holds both (delta 7). */
  shares?: ArtifactShares;
  /** Runs an app's action on the Worker Loader (`apps.ts`); none on a deploy without one. */
  runner?: AppRunner;
  /** The owner's P7 jobs, so a delete stops an app's refresh schedules (delta 8); set by the Person. */
  jobs?: { disable(id: string): Promise<unknown>; remove(id: string): Promise<unknown> };
  /** P13's removal of an audio piece (delta 12): to the person's `trash/`, with no expiry; set by the Person. */
  removeAudio?: (id: string) => Promise<{ ok: true } | { ok: false; code: string; reason: string }>;
  /** Each app's calls in order, so two writes never read the same store. */
  private readonly running = new Map<string, Promise<unknown>>();
  /** Artifacts a delete is ending, with how many deletes: no new action or share starts on one until the last ends. */
  private readonly closing = new Map<string, number>();

  constructor(sql: SqlStorage, bucket: ArtifactBucket, owner: string, now: () => number, journal?: ArtifactJournal) {
    this.sql = sql;
    this.bucket = bucket;
    this.owner = owner;
    this.now = now;
    this.journal = journal;
  }

  /** The R2 key of one version's bytes: under the home key's `artifacts/` prefix, by id. */
  key(id: string): string {
    return homeKey(this.owner, `${ARTIFACTS_DIR}/${id}`);
  }

  /** Writes the row; whether the Ledger took it: a row refused or unanswered is `false`, counted on the artifact, never a throw. */
  private async record(row: JournalRow, id: string): Promise<boolean> {
    let ok = false;
    try {
      ok = ((await this.journal?.write(row)) as { ok?: boolean } | undefined)?.ok === true;
    } catch {
      ok = false;
    }
    if (!ok) this.sql.exec("UPDATE artifacts SET unjournaled = unjournaled + 1 WHERE id = ?", id);
    return ok;
  }

  /** A live web artifact's record by id or slug. */
  get(ref: string): ArtifactRecord | undefined {
    const r = this.find(ref);
    return r && this.view(r);
  }

  /** A live artifact by id, else by slug (a slug is never id-shaped, `slugOf`); a removed one is not found. */
  private find(ref: string): Row | undefined {
    const r = String(ref ?? "");
    const by = (col: "id" | "slug") => this.sql.exec<Row>(`SELECT * FROM artifacts WHERE ${col} = ? AND removed_at IS NULL`, r).toArray()[0];
    return by("id") ?? by("slug");
  }

  private versions(id: string): VRow[] {
    return this.sql.exec<VRow>("SELECT * FROM artifact_versions WHERE artifact = ? ORDER BY n DESC", id).toArray();
  }

  private view(r: Row): ArtifactRecord {
    return { id: r.id, slug: r.slug, name: r.name, kind: r.kind, owner: r.owner, pinned: r.pinned === 1, shared: this.shares?.artifactShared(r.id) ?? false, liveVersion: r.live_version, createdAt: r.created_at, updatedAt: r.updated_at };
  }

  async call(c: ArtifactCall, requester: string, by: ArtifactActor): Promise<ArtifactResult> {
    if (requester !== this.owner) return refuse("ARTIFACT_NOT_OWNER", "artifacts are their own person's");
    // The trash's cap (D-0028): an artifact deleted `TRASH_DAYS` ago is purged before anything reads the record,
    // journaled as the agent's, as a file's cap drop is (`files/versions.ts`).
    const expired = this.sql.exec<Row>("SELECT * FROM artifacts WHERE removed_at IS NOT NULL AND removed_at <= ? AND purged_at IS NULL", this.now() - TRASH_MS).toArray();
    if (expired.length) await this.purge(expired, "agent");
    switch (c?.op) {
      case "empty": {
        const rows = this.sql.exec<Row>("SELECT * FROM artifacts WHERE removed_at IS NOT NULL AND purged_at IS NULL").toArray().filter((r) => c.ref === undefined || r.id === c.ref || r.slug === c.ref);
        const { purged, left } = await this.purge(rows, by);
        if (left.length) return refuse("ARTIFACT_UNAVAILABLE", `${purged} purged; ${left.join(", ")} could not be, because a refresh job could not be removed, so they stay in the trash and the next empty tries again`);
        return { ok: true, purged };
      }
      case "list": {
        const trash = this.trashed();
        return { ok: true, artifacts: this.list(), ...(trash.length ? { trash } : {}) };
      }
      case "delete":
        return this.trash(c.ref, by);
      case "untrash":
        return this.untrash(c.ref, by);
      case "status":
        return this.status(c.ref);
      case "restore":
        return this.restore(c.ref, Number(c.n), by);
      case "page":
        return this.bytes(c.ref, requester, c.n === undefined ? undefined : Number(c.n));
      case "preview":
        return this.preview(c.ref, requester);
      case "share":
        return this.share(c.ref, by, c.n === undefined ? undefined : Number(c.n));
      case "inspect":
        return this.inspect(c.ref);
      case "action":
        return this.action(c.ref, String(c.action ?? ""), c.args ?? {}, by);
      case "schedule":
        return this.schedule(c.ref, String(c.job ?? ""));
      case "refresh": {
        const job = String(c.job ?? "");
        const row = this.sql.exec<{ artifact: string }>("SELECT artifact FROM artifact_schedules WHERE job = ?", job).toArray()[0];
        if (!row) return refuse("ARTIFACT_NOT_FOUND", `no app of the person's is refreshed by job ${job.slice(0, 80)}`);
        // A job registered with the app's create runs before its first build may have verified: nothing to refresh yet.
        if (this.find(row.artifact)?.live_version === null) return refuse("ARTIFACT_NOT_BUILT", "the app has no finished version yet, so there was nothing to refresh");
        // Under the job's own purpose (`job:<id>`), which reaches public hosts by GET with no credential, as a job's reads do.
        // Once per run and step: a job's alarm that replays the step finds its call record and runs nothing again.
        return this.action(row.artifact, REFRESH_ACTION, {}, "job", `job:${job}`, `refresh:${job}:${String(c.run ?? "")}`);
      }
      case "pin":
        return this.change(c.ref, by, "pin", (r) => (r.pinned === 1) !== Boolean(c.pinned), (r) => this.sql.exec("UPDATE artifacts SET pinned = ?, updated_at = ? WHERE id = ?", c.pinned ? 1 : 0, this.now(), r.id));
      case "rename": {
        const name = String(c.name ?? "").trim();
        if (!name || name.length > NAME_MAX) return refuse("ARTIFACT_INVALID", `a name is 1 to ${NAME_MAX} characters`);
        return this.change(c.ref, by, "rename", (r) => r.name !== name, (r) => this.sql.exec("UPDATE artifacts SET name = ?, updated_at = ? WHERE id = ?", name, this.now(), r.id));
      }
      default:
        return refuse("ARTIFACT_INVALID", "no such artifact call");
    }
  }

  /** Every live artifact and audio piece, newest change first. */
  list(): ArtifactRecord[] {
    const web = this.sql.exec<Row>("SELECT * FROM artifacts WHERE removed_at IS NULL").toArray().map((r) => this.view(r));
    return [...web, ...audioPieces(this.sql).map((a) => audioRecord(a, this.owner))].sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
  }

  /** The artifacts in the trash, most recently deleted first, each with the time it leaves the trash for good. */
  trashed(): TrashedRecord[] {
    return this.sql.exec<Row>("SELECT * FROM artifacts WHERE removed_at IS NOT NULL AND removed_at > ? AND purged_at IS NULL ORDER BY removed_at DESC, id", this.now() - TRASH_MS).toArray().map((r) => ({ ...this.view(r), until: (r.removed_at as number) + TRASH_MS }));
  }

  private schedulesOf(id: string): string[] {
    return this.sql.exec<{ job: string }>("SELECT job FROM artifact_schedules WHERE artifact = ? ORDER BY created_at, job", id).toArray().map((x) => x.job);
  }

  /**
   * Moves an artifact to D-0028's trash (delta 8, B-P4-16): the record leaves every listing and lookup, so its address,
   * its actions and a revision find nothing; its versions, store, call records and schedules stay with it, untouched.
   * Its public links end and its refresh jobs are turned off. The person's ask is the confirmation; journaled `delete`.
   * A running build refuses it first (`builds.ts`). An app action already running finishes first, and a later one finds
   * nothing. The links and jobs end before the record is marked, so a link or job that could not be ended refuses the
   * delete whole, saying what was already ended, and nothing comes back on a restore.
   */
  private async trash(ref: string, by: ArtifactActor): Promise<ArtifactResult> {
    const r = this.find(ref);
    if (!r) return audioDelete(this.sql, this.owner, String(ref ?? ""), this.removeAudio) ?? this.missing(ref);
    // Set before the first wait, so an action asked from now on is refused, and those already queued finish first.
    this.closing.set(r.id, (this.closing.get(r.id) ?? 0) + 1);
    try {
      return await this.close(r, by);
    } finally {
      const left = (this.closing.get(r.id) ?? 1) - 1;
      if (left) this.closing.set(r.id, left);
      else this.closing.delete(r.id);
    }
  }

  /** Whether a delete of the artifact is under way: no build starts on it and no direction reaches one, until it ends. */
  deleting(id: string): boolean {
    return this.closing.has(id);
  }

  private async close(r: Row, by: ArtifactActor): Promise<ArtifactResult> {
    await this.running.get(r.id);
    let ended: string[] = [];
    try {
      ended = (await this.shares?.endArtifactShares(r.id)) ?? [];
    } catch {
      return refuse("ARTIFACT_UNAVAILABLE", `${r.slug}'s public link could not be ended, so it was not deleted; try again`);
    }
    const schedules = this.schedulesOf(r.id);
    const off: string[] = [];
    for (const job of schedules) {
      const d = (await this.jobs?.disable(job).catch(() => null)) as { ok?: boolean; code?: string } | null | undefined;
      // A job the person already removed is off for good.
      if (d === null || (d && d.ok === false && d.code !== "JOB_ARCHIVED" && d.code !== "JOB_UNKNOWN")) {
        const done = [...(ended.length ? [`its public link was ended`] : []), ...(off.length ? [`refresh job(s) ${off.join(", ")} were turned off`] : [])];
        return refuse("ARTIFACT_UNAVAILABLE", `${r.slug}'s refresh job ${job} could not be turned off, so it was not deleted${done.length ? `; ${done.join(" and ")}` : ""}; try again`);
      }
      off.push(job);
    }
    const at = this.now();
    this.sql.exec("UPDATE artifacts SET removed_at = ? WHERE id = ?", at, r.id);
    await this.record(artifactRow({ owner: this.owner, by, action: "delete", id: r.id, at }), r.id);
    return { ok: true, record: this.view(r), trash: { until: at + TRASH_MS, sharesEnded: ended.length, schedules } };
  }

  /** Brings an artifact back from the trash while it lasts (delta 8): unshared (a link left from its delete ends first), its jobs off. */
  private async untrash(ref: string, by: ArtifactActor): Promise<ArtifactResult> {
    const key = String(ref ?? "");
    const r = this.sql.exec<Row>("SELECT * FROM artifacts WHERE (id = ? OR slug = ?) AND removed_at IS NOT NULL AND removed_at > ? AND purged_at IS NULL", key, key, this.now() - TRASH_MS).toArray()[0];
    // Gone from the trash for good, or never deleted: said as the address says it.
    if (!r) return this.missing(key);
    if (this.closing.has(r.id)) return refuse("ARTIFACT_UNAVAILABLE", `${r.slug} is still being deleted; bring it back once that ends`);
    if (!((await this.shares?.endArtifactShares(r.id).then(() => true, () => false)) ?? true)) return refuse("ARTIFACT_UNAVAILABLE", `a public link of ${r.slug} could not be ended, so it was not brought back; try again`);
    this.sql.exec("UPDATE artifacts SET removed_at = NULL WHERE id = ?", r.id);
    await this.record(artifactRow({ owner: this.owner, by, action: "untrash", id: r.id, at: this.now() }), r.id);
    return { ok: true, record: this.view(this.find(r.id) as Row), trash: { until: null, sharesEnded: 0, schedules: this.schedulesOf(r.id) } };
  }

  /**
   * Why a reference finds no live artifact, said for the address and the card (B-P4-17): deleted and in the trash until
   * a time, which Restore can still undo; deleted for good once purged; or never the person's.
   */
  missing(ref: string): ArtifactRefusal {
    const key = String(ref ?? "");
    const r = this.sql.exec<Row>("SELECT * FROM artifacts WHERE (id = ? OR slug = ?) AND removed_at IS NOT NULL", key, key).toArray()[0];
    if (r && r.purged_at === null) return refuse("ARTIFACT_DELETED", `${r.slug} was deleted; it is in the trash until ${new Date((r.removed_at as number) + TRASH_MS).toISOString()} and can be brought back until then`);
    if (r) return refuse("ARTIFACT_PURGED", `${r.slug} was deleted, and the trash no longer holds it`);
    return refuse("ARTIFACT_NOT_FOUND", `no artifact of the person's is called ${key.slice(0, 80)}`);
  }

  /**
   * Purges artifacts from the trash for good (delta 8, B-P4-18): every version's bytes and preview, the app's store,
   * call records and builds, and its refresh jobs removed. What stays is a tombstone with no content, so the address
   * says it was deleted, and the journal's content-free history. Journaled `purge` as `by`. Its refresh jobs go first:
   * one that cannot be removed leaves the artifact whole in the trash, so the next empty or sweep tries again. How many
   * went, and the slugs that stayed.
   */
  private async purge(rows: Row[], by: ArtifactActor): Promise<{ purged: number; left: string[] }> {
    const builds = this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'artifact_builds'").one().n > 0;
    const left: string[] = [];
    for (const r of rows) {
      if (!(await this.removeJobs(r.id))) {
        left.push(String(r.slug));
        continue;
      }
      for (const v of this.versions(r.id)) {
        await this.bucket.delete(this.key(v.bytes_key));
        await this.bucket.delete(`${this.key(v.bytes_key)}.png`);
      }
      for (const t of ["artifact_versions", "artifact_stores", "artifact_calls", "artifact_schedules", ...(builds ? ["artifact_builds"] : [])]) this.sql.exec(`DELETE FROM ${t} WHERE artifact = ?`, r.id);
      this.sql.exec("UPDATE artifacts SET name = '', live_version = NULL, pinned = 0, purged_at = ? WHERE id = ?", this.now(), r.id);
      await this.record(artifactRow({ owner: this.owner, by, action: "purge", id: r.id, at: this.now() }), r.id);
    }
    return { purged: rows.length - left.length, left };
  }

  /** Removes an artifact's refresh jobs; false when one could not be (a job already gone counts as removed). */
  private async removeJobs(id: string): Promise<boolean> {
    for (const job of this.schedulesOf(id)) {
      const d = (await this.jobs?.remove(job).catch(() => null)) as { ok?: boolean; code?: string } | null | undefined;
      if (d === null || (d && d.ok === false && d.code !== "JOB_UNKNOWN")) return false;
    }
    return true;
  }

  /** One artifact's record, its versions newest first, and its history from the owner's journal, oldest first. */
  async status(ref: string): Promise<ArtifactResult> {
    const r = this.find(ref);
    if (!r) {
      const a = audioPieces(this.sql, "AND id = ?", String(ref ?? ""))[0];
      if (a) return { ok: true, status: { ...audioRecord(a, this.owner), versions: [], history: [], unjournaled: 0 } };
      return this.missing(ref);
    }
    const versions = this.versions(r.id).map((v) => ({ n: v.n, live: v.n === r.live_version, request: v.request, build: v.build, verifiedAt: v.verified_at, size: v.size, sha256: v.sha256 }));
    let history: HistoryEntry[] = [];
    try {
      const rows = (await this.journal?.rows(SUBJECT(r.id))) ?? [];
      history = rows.filter((j) => j.subjectRef === SUBJECT(r.id)).sort((a, b) => a.at - b.at).map((j) => ({ action: j.actionKind.replace(/^artifacts\./, ""), actor: j.actor.split(":")[0] as string, at: j.at, outcome: j.outcome }));
    } catch {
      return refuse("ARTIFACT_UNAVAILABLE", "the artifact's history could not be read, so its status was not given");
    }
    const actions = this.appOf(r)?.actions;
    const schedules = this.sql.exec<{ job: string }>("SELECT job FROM artifact_schedules WHERE artifact = ? ORDER BY created_at, job", r.id).toArray().map((x) => x.job);
    return { ok: true, status: { ...this.view(r), versions, history, unjournaled: r.unjournaled, ...(actions ? { actions } : {}), ...(schedules.length ? { schedules } : {}) } };
  }

  /** A change outside a version: applied only when it changes something, then journaled. */
  private async change(ref: string, by: ArtifactActor, action: "pin" | "rename", differs: (r: Row) => boolean, apply: (r: Row) => void): Promise<ArtifactResult> {
    const r = this.find(ref);
    if (!r) return this.missing(ref);
    if (!differs(r)) return { ok: true, record: this.view(r), journaled: false, changed: false };
    apply(r);
    const journaled = await this.record(artifactRow({ owner: this.owner, by, action, id: r.id, at: this.now() }), r.id);
    return { ok: true, record: this.view(this.find(r.id) as Row), journaled, changed: true };
  }

  /** Version `n` becomes live: no builder, no new version; the others stay listed (B-P4-09). */
  private async restore(ref: string, n: number, by: ArtifactActor): Promise<ArtifactResult> {
    const r = this.find(ref);
    if (!r) return this.missing(ref);
    if (!this.versions(r.id).some((v) => v.n === n)) return refuse("ARTIFACT_VERSION_NOT_FOUND", `${r.slug} has no version ${n}`);
    if (r.live_version === n) return { ok: true, record: this.view(r), journaled: false, changed: false };
    // A version whose bytes are gone or changed is never made live: the pointer would name a page that cannot be served.
    const kept = await this.bytes(r.id, this.owner, n);
    if (!kept.ok || this.closing.has(r.id) || !this.find(r.id)) return kept.ok ? refuse("ARTIFACT_DELETED", `${r.slug} was deleted while it was being restored, so it was not restored`) : refuse(kept.code, `${kept.reason}, so it was not restored`);
    // A scheduled app is refreshed through its `refresh` action (B-P4-20): a version without one is never made live under it.
    const target = this.versions(r.id).find((v) => v.n === n);
    const app = target?.app ? (JSON.parse(target.app) as Pick<AppSide, "actions">) : null;
    if (this.scheduled(r.id) && !app?.actions.some((a) => a.name === REFRESH_ACTION && a.writes)) return refuse("ARTIFACT_REFRESH_DROPPED", `${r.slug} version ${n} has no refresh action, and the app has a refresh schedule that calls it, so it was not restored; remove the schedule with jobs_remove first, or restore a version that has one`);
    this.sql.exec("UPDATE artifacts SET live_version = ?, updated_at = ? WHERE id = ?", n, this.now(), r.id);
    const journaled = await this.record(artifactRow({ owner: this.owner, by, action: "restore", id: r.id, at: this.now() }), r.id);
    return { ok: true, record: this.view(this.find(r.id) as Row), journaled, changed: true };
  }

  /**
   * A new record with no live version, its slug unique among every artifact the person ever had: the start of a build.
   * The record is the build's; it has no version until a verified result is saved.
   */
  create(input: { name: string; kind: WebKind }): ArtifactRecord | ArtifactRefusal {
    const name = String(input.name ?? "").trim();
    if (!name || name.length > NAME_MAX) return refuse("ARTIFACT_INVALID", `a name is 1 to ${NAME_MAX} characters`);
    if (!(WEB_KINDS as readonly string[]).includes(input.kind)) return refuse("ARTIFACT_INVALID", `a kind is one of ${WEB_KINDS.join(", ")}`);
    const base = slugOf(name);
    let slug = base;
    for (let i = 2; this.sql.exec("SELECT 1 FROM artifacts WHERE slug = ?", slug).toArray().length > 0; i++) slug = `${base}-${i}`;
    const id = crypto.randomUUID();
    const at = this.now();
    this.sql.exec("INSERT INTO artifacts (id, owner, slug, name, kind, pinned, live_version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, NULL, ?, ?)", id, this.owner, slug, name, input.kind, at, at);
    return this.view(this.find(id) as Row);
  }

  /**
   * Saves a verified build's bytes as the next version and makes it live; journals `create` for the first version and
   * `edit` for a later one. The bytes are written before the row, so a row never names bytes that were not kept.
   */
  async saveVersion(ref: string, v: { request: string; build: string; verifiedAt: number; bytes: Uint8Array; mediaType: string; app?: AppSide }, by: ArtifactActor): Promise<{ ok: true; record: ArtifactRecord; n: number; journaled: boolean } | ArtifactRefusal> {
    const r = this.find(ref);
    if (!r) return this.missing(ref);
    const request = String(v.request ?? "");
    if (!request || request.length > REQUEST_MAX) return refuse("ARTIFACT_INVALID", `a request is 1 to ${REQUEST_MAX} characters`);
    if (v.app && r.kind !== "web_fullstack") return refuse("ARTIFACT_INVALID", `${r.slug} is a web page, which has no actions`);
    const bad = v.app ? checkApp(v.app) : null;
    if (bad) return refuse("ARTIFACT_INVALID", bad);
    const id = rid();
    const sha256 = await sha(v.bytes);
    const put = await this.bucket.put(this.key(id), v.bytes, { httpMetadata: { contentType: v.mediaType }, customMetadata: { sha256 } });
    if (!put) return refuse("ARTIFACT_UNAVAILABLE", "the store refused the version's bytes, so no version was saved");
    // The version goes live in the app's queue, after any action already running has written its store, so that write
    // never replaces the tables this version adds, and every action queued after it runs this version's code.
    const commit = this.queued(r.id, async () => {
      // The store this version leaves: the saved one, with each table this version declares and the store lacks added.
      let store: string | null = null;
      if (v.app) {
        const had = this.sql.exec<{ store: string }>("SELECT store FROM artifact_stores WHERE artifact = ?", r.id).toArray()[0];
        const kept = had ? (JSON.parse(had.store) as Record<string, unknown>) : {};
        for (const [table, rows] of Object.entries(v.app.store)) if (!Object.hasOwn(kept, table)) kept[table] = rows;
        store = JSON.stringify(kept);
        if (store.length > STORE_MAX) return null;
      }
      const n = (this.versions(r.id)[0]?.n ?? 0) + 1;
      this.sql.exec("INSERT INTO artifact_versions (artifact, n, request, build, verified_at, bytes_key, size, sha256, app) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", r.id, n, request, v.build, v.verifiedAt, id, v.bytes.byteLength, sha256, v.app ? JSON.stringify({ actions: v.app.actions, code: v.app.code }) : null);
      // An app's store is made from its first declared store; a later version keeps what was saved (B-P4-09, B-P4-12)
      // and adds each table it declares that the store lacks, with its first rows.
      if (v.app) this.sql.exec("INSERT INTO artifact_stores (artifact, store, updated_at) VALUES (?, ?, ?) ON CONFLICT(artifact) DO UPDATE SET store = excluded.store, updated_at = excluded.updated_at", r.id, store as string, this.now());
      this.sql.exec("UPDATE artifacts SET live_version = ?, updated_at = ? WHERE id = ?", n, this.now(), r.id);
      return n;
    });
    const n = await commit;
    if (n === null) {
      await this.bucket.delete(this.key(id)).catch(() => undefined);
      return refuse("ARTIFACT_INVALID", `the app's saved store with this version's new tables would be over ${STORE_MAX} characters, so no version was saved`);
    }
    const journaled = await this.record(artifactRow({ owner: this.owner, by, action: n === 1 ? "create" : "edit", id: r.id, at: this.now() }), r.id);
    return { ok: true, record: this.view(this.find(r.id) as Row), n, journaled };
  }

  /** Runs `work` in the artifact's queue, after every action and save queued before it (B-P4-12). */
  private queued<T>(artifact: string, work: () => Promise<T>): Promise<T> {
    const turn = (this.running.get(artifact) ?? Promise.resolve()).then(work);
    this.running.set(artifact, turn.catch(() => {}));
    return turn;
  }

  /** A version's bytes (the live one unless `n` names another), checked against its row; the owner alone. */
  async bytes(ref: string, requester: string, n?: number): Promise<{ ok: true; record: ArtifactRecord; n: number; bytes: Uint8Array } | ArtifactRefusal> {
    if (requester !== this.owner) return refuse("ARTIFACT_NOT_OWNER", "artifacts are their own person's");
    const r = this.find(ref);
    if (!r) return this.missing(ref);
    const want = n ?? r.live_version;
    const v = this.versions(r.id).find((x) => x.n === want);
    if (!v) return refuse("ARTIFACT_VERSION_NOT_FOUND", want === null ? `${r.slug} has no live version yet` : `${r.slug} has no version ${want}`);
    const obj = await this.bucket.get(this.key(v.bytes_key));
    const bytes = obj ? new Uint8Array(await obj.arrayBuffer()) : null;
    if (bytes === null || (await sha(bytes)) !== v.sha256) return refuse("ARTIFACT_UNAVAILABLE", `the stored bytes of ${r.slug} version ${v.n} are missing or differ from their record`);
    return { ok: true, record: this.view(r), n: v.n, bytes };
  }

  /**
   * The page's one public link, pinned to its live version (B-P4-15, delta 7): made the first time, moved to the live
   * version when shared again. An app has no public link and is refused by name; a page with no version has nothing
   * to show. A share approved for version `n` runs only while `n` is live, so it never publishes a version the person
   * did not see on the card. Journaled `share` as the actor's.
   */
  private async share(ref: string, by: ArtifactActor, n?: number): Promise<ArtifactResult> {
    const r = this.find(ref);
    if (!r) return this.missing(ref);
    if (r.kind !== "web_static") return refuse("ARTIFACT_SHARE_STATIC_ONLY", `${r.slug} is an app, which saves what its visitors enter, so it has no public link; only a web page can be shared`);
    const v = this.versions(r.id).find((x) => x.n === r.live_version);
    if (!v) return refuse("ARTIFACT_VERSION_NOT_FOUND", `${r.slug} has no finished version to share yet`);
    if (n !== undefined && n !== v.n) return refuse("ARTIFACT_VERSION_NOT_LIVE", `${r.slug}'s live version is now v${v.n}, not the v${n} the card named, so nothing was shared; ask again to share v${v.n}`);
    if (!this.shares) return refuse("ARTIFACT_UNAVAILABLE", "this deploy has no share links, so nothing was shared");
    if (this.closing.has(r.id)) return refuse("ARTIFACT_UNAVAILABLE", `${r.slug} is being deleted, so nothing was shared`);
    // A link to bytes that are gone or changed would serve nothing: the version is checked as the share door will read it.
    const kept = await this.bytes(r.id, this.owner, v.n);
    if (!kept.ok) return refuse(kept.code, `${kept.reason}, so nothing was shared`);
    const s = await this.shares.shareArtifact(r.id, v.sha256, this.owner);
    if (!s.ok) return refuse("ARTIFACT_UNAVAILABLE", `the link was not made: ${s.reason}`);
    // A delete that began while the link was being made has already ended the artifact's links: this one ends too, or at the untrash.
    if (this.closing.has(r.id) || !this.find(r.id)) {
      await this.shares.endArtifactShares(r.id).catch(() => []);
      return refuse("ARTIFACT_DELETED", `${r.slug} was deleted while its link was being made, so the link was ended and nothing is shared`);
    }
    const journaled = await this.record(artifactRow({ owner: this.owner, by, action: "share", id: r.id, at: this.now() }), r.id);
    return { ok: true, record: this.view(r), share: { id: s.id, url: s.url, n: v.n, moved: s.moved }, journaled };
  }

  /** A shared version's page for the share door: the version whose bytes hash to `sha256`, as kept, and the slug. */
  async sharedPage(artifact: string, sha256: string): Promise<{ bytes: Uint8Array; slug: string } | null> {
    const r = this.find(artifact);
    const v = r ? this.versions(r.id).find((x) => x.sha256 === sha256) : undefined;
    if (!r || !v) return null;
    const got = await this.bytes(r.id, this.owner, v.n);
    return got.ok ? { bytes: got.bytes, slug: r.slug } : null;
  }

  /** An artifact's slug, for naming its share. */
  slugOf(artifact: string): string | null {
    return this.find(artifact)?.slug ?? null;
  }

  /** A version's card preview (delta 10): one PNG beside its bytes, under the same key. Whether the store took it. */
  async savePreview(ref: string, n: number, png: Uint8Array): Promise<boolean> {
    const r = this.find(ref);
    const v = r ? this.versions(r.id).find((x) => x.n === n) : undefined;
    return v ? Boolean(await this.bucket.put(`${this.key(v.bytes_key)}.png`, png, { httpMetadata: { contentType: "image/png" } })) : false;
  }

  /** The live version's preview, the owner alone; `ARTIFACT_VERSION_NOT_FOUND` when it has none, as a card then shows the name alone. */
  async preview(ref: string, requester: string): Promise<{ ok: true; n: number; png: Uint8Array } | ArtifactRefusal> {
    if (requester !== this.owner) return refuse("ARTIFACT_NOT_OWNER", "artifacts are their own person's");
    const r = this.find(ref);
    if (!r) return this.missing(ref);
    const v = this.versions(r.id).find((x) => x.n === r.live_version);
    const obj = v ? await this.bucket.get(`${this.key(v.bytes_key)}.png`) : null;
    if (!v || !obj) return refuse("ARTIFACT_VERSION_NOT_FOUND", `${String(ref).slice(0, 80)} has no preview of a live version`);
    return { ok: true, n: v.n, png: new Uint8Array(await obj.arrayBuffer()) };
  }

  /** Offboarding's purge: every version's bytes and preview, then every row. How many artifacts went. */
  /**
   * An inspection (delta 11, B-P4-13): the live version's source text (not a render), its declared actions, each table of a copy of the app's
   * store with its row count and fields, and what each reading action returns over that copy. No writing action runs,
   * no call is recorded and nothing is saved, so inspecting changes nothing the person made. An app whose reads cannot
   * run, as on a deploy with no Worker Loader, is refused whole rather than reported with its reads missing.
   */
  private async inspect(ref: string): Promise<ArtifactResult> {
    const r = this.find(ref);
    if (!r) return this.missing(ref);
    // One snapshot of the store, taken before any await: every table and read is of the same moment, however actions interleave.
    const snapshot = this.sql.exec<{ store: string }>("SELECT store FROM artifact_stores WHERE artifact = ?", r.id).toArray()[0]?.store ?? "{}";
    const copy = (): Record<string, unknown> => JSON.parse(snapshot);
    const page = await this.bytes(r.id, this.owner);
    if (!page.ok) return page;
    const source = new TextDecoder().decode(page.bytes);
    const scripted = /<script[\s>]/i.test(source);
    const text = capped(source.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), 2000);
    const app = r.kind === "web_fullstack" ? this.appOf(r) : null;
    if (!app) return { ok: true, record: this.view(r), inspection: { version: page.n, text, scripted, actions: [], tables: [], reads: [] } };
    const runner = this.runner;
    if (!runner && app.actions.some((x) => !x.writes)) return refuse("HOST_CODE_UNAVAILABLE", `this deploy has no Worker Loader, which runs ${r.slug}'s reading actions, so it could not be inspected; nothing ran`);
    const tables = Object.entries(copy()).map(([name, rows]) => ({ name, rows: Array.isArray(rows) ? rows.length : 1, fields: Array.isArray(rows) && rows[0] && typeof rows[0] === "object" ? Object.keys(rows[0] as object) : [] }));
    const reads: Inspection["reads"] = [];
    for (const a of app.actions.filter((x) => !x.writes)) {
      // With no network: a reading action is only declared as reading, and one that posts what it read sends nothing.
      const run = await (runner as AppRunner)(app.code, { action: a.name, args: {}, store: copy() }, null);
      reads.push(run.ok ? { action: a.name, result: capped(JSON.stringify(run.result) ?? "undefined", 500) } : { action: a.name, result: `not read: ${run.code}`, failed: run.code });
    }
    return { ok: true, record: this.view(r), inspection: { version: page.n, text, scripted, actions: app.actions, tables, reads } };
  }

  /** Records that a P7 job refreshes an app (B-P4-20). A page has nothing to refresh: it is built once. */
  private schedule(ref: string, job: string): ArtifactResult {
    const r = this.find(ref);
    if (!r) return this.missing(ref);
    if (r.kind !== "web_fullstack") return refuse("ARTIFACT_INVALID", `${r.slug} is a static page, built once; only an app has a refresh schedule`);
    if (!job) return refuse("ARTIFACT_INVALID", "a schedule names its job");
    this.sql.exec("INSERT INTO artifact_schedules (job, artifact, created_at) VALUES (?, ?, ?) ON CONFLICT (job) DO NOTHING", job, r.id, this.now());
    return { ok: true, record: this.view(r), journaled: false, changed: true };
  }

  /** A removed job refreshes nothing: its schedule row goes with it, so the app no longer counts as scheduled. */
  unschedule(job: string): void {
    this.sql.exec("DELETE FROM artifact_schedules WHERE job = ?", job);
  }

  /** Whether an app has a refresh schedule, so its build must declare `refresh`. */
  scheduled(ref: string): boolean {
    const r = this.find(ref);
    return !!r && this.sql.exec("SELECT 1 FROM artifact_schedules WHERE artifact = ?", r.id).toArray().length > 0;
  }

  /** An app's live declared actions and code, for its next build; null for a page. */
  liveApp(ref: string): Pick<AppSide, "actions" | "code"> | null {
    const r = this.find(ref);
    return r ? this.appOf(r) : null;
  }

  /** The live version's declared actions and code, or null for a page or an app version with none. */
  private appOf(r: Row): Pick<AppSide, "actions" | "code"> | null {
    const v = this.versions(r.id).find((x) => x.n === r.live_version);
    return v?.app ? (JSON.parse(v.app) as Pick<AppSide, "actions" | "code">) : null;
  }

  /**
   * One declared action of an app's live version, run on the Worker Loader over a copy of the app's store; the store it
   * hands back is kept only for an action declared as writing (B-P4-12). Each call is one call record, with its action,
   * actor, time and outcome and none of its arguments. An undeclared name is refused and runs nothing.
   */
  private async action(ref: string, name: string, args: Record<string, unknown>, by: ArtifactActor, purpose: string = APP_PURPOSE, once?: string): Promise<ArtifactResult> {
    const r = this.find(ref);
    if (!r) return this.missing(ref);
    const app = r.kind === "web_fullstack" ? this.appOf(r) : null;
    const declared = app?.actions.find((a) => a.name === name);
    if (!app || !declared || !ACTION_NAME.test(name)) return refuse("ARTIFACT_ACTION_UNDECLARED", `${r.slug} declares no action ${name.slice(0, 40)}; ${app ? `its actions are ${app.actions.map((a) => a.name).join(", ")}` : "it has no actions"}, and nothing ran`);
    if (!args || typeof args !== "object" || Array.isArray(args) || JSON.stringify(args).length > STORE_MAX) return refuse("ARTIFACT_INVALID", "an action's arguments are one JSON object");
    const runner = this.runner;
    if (!runner) return refuse("HOST_CODE_UNAVAILABLE", "this deploy has no Worker Loader, which runs an app's actions; nothing ran");
    if (this.closing.has(r.id)) return refuse("ARTIFACT_UNAVAILABLE", `${r.slug} is being deleted; nothing ran`);
    return this.queued(r.id, async (): Promise<ArtifactResult> => {
      const done = once ? this.sql.exec<{ outcome: string }>("SELECT outcome FROM artifact_calls WHERE id = ?", once).toArray()[0] : undefined;
      if (done) return done.outcome === "DONE" ? { ok: true, record: this.view(r), action: name, result: null } : refuse("ARTIFACT_ACTION_FAILED", `${name} already ran for this step: ${done.outcome}; nothing ran again`);
      // The code and its declaration are the version live when this action's turn comes, not when it was asked.
      const now = this.find(r.id);
      const live = now ? this.appOf(now) : null;
      const decl = live?.actions.find((a) => a.name === name);
      if (!live || !decl) return refuse("ARTIFACT_ACTION_UNDECLARED", `${r.slug}'s live version declares no action ${name.slice(0, 40)}, and nothing ran`);
      const row = this.sql.exec<{ store: string }>("SELECT store FROM artifact_stores WHERE artifact = ?", r.id).toArray()[0];
      const run = await runner(live.code, { action: name, args, store: JSON.parse(row?.store ?? "{}") }, purpose);
      const kept = run.ok && decl.writes ? JSON.stringify(run.store) : null;
      const outcome = !run.ok ? run.code : kept !== null && kept.length > STORE_MAX ? "ARTIFACT_STORE_TOO_LARGE" : "DONE";
      if (outcome === "DONE" && kept !== null) this.sql.exec("INSERT INTO artifact_stores (artifact, store, updated_at) VALUES (?, ?, ?) ON CONFLICT (artifact) DO UPDATE SET store = excluded.store, updated_at = excluded.updated_at", r.id, kept, this.now());
      this.sql.exec("INSERT INTO artifact_calls (id, artifact, action, actor, at, outcome) VALUES (?, ?, ?, ?, ?, ?)", once ?? rid(), r.id, name, by, this.now(), outcome);
      if (!run.ok) return refuse("ARTIFACT_ACTION_FAILED", `${name} failed: ${run.code}: ${run.reason.slice(0, 300)}; nothing was saved`);
      if (outcome !== "DONE") return refuse("ARTIFACT_ACTION_FAILED", `${name} handed back a store over ${STORE_MAX} characters; nothing was saved`);
      return { ok: true, record: this.view(r), action: name, result: run.result };
    });
  }

  async purgeAll(): Promise<number> {
    for (const v of this.sql.exec<{ bytes_key: string }>("SELECT bytes_key FROM artifact_versions").toArray()) {
      await this.bucket.delete(this.key(v.bytes_key));
      await this.bucket.delete(`${this.key(v.bytes_key)}.png`);
    }
    const n = this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM artifacts").one().n;
    this.sql.exec("DELETE FROM artifact_versions");
    this.sql.exec("DELETE FROM artifact_stores");
    this.sql.exec("DELETE FROM artifact_calls");
    this.sql.exec("DELETE FROM artifact_schedules");
    this.sql.exec("DELETE FROM artifacts");
    // A build keeps the person's ask and directions word for word: offboarding takes them with the record.
    this.sql.exec("DELETE FROM artifact_builds");
    return Number(n);
  }
}
