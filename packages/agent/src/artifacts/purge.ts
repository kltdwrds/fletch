// The trash's end (P4 delta 8, B-P4-17, B-P4-18): what a purge removes, what its tombstone keeps, and what a reference
// to an artifact no longer live says. A purge removes every version's bytes and preview, the app's store, call records,
// builds and refresh jobs, and clears the cards and notices of its builds and shares in each chat down to its id. The
// tombstone keeps the artifact's id, kind and times, and in place of its slug a hash of the slug with the id, so the old
// address still says it was deleted while no store holds its name. The record (`store.ts`) calls these over its storage.
import { TRASH_MS } from "../files/versions.ts";
import { logCaughtFault } from "../obs/fault.ts";
import { log } from "../obs/log.ts";
import type { ArtifactActor, ArtifactRefusal } from "./calls.ts";
import type { ArtifactBucket } from "./store.ts";

/** An artifact the trash holds and shows: deleted less than `TRASH_MS` ago (the bound), not yet purged. */
export const IN_TRASH = "removed_at IS NOT NULL AND removed_at > ? AND purged_at IS NULL";

/** The R2 keys of purged versions not yet deleted: the rows went first, and each later sweep deletes what is left. */
export const PURGE_KEYS_SCHEMA = `CREATE TABLE IF NOT EXISTS artifact_purge_keys (key TEXT PRIMARY KEY, at INTEGER NOT NULL)`;

/** The chats that raised a share card naming an artifact, kept as each card is raised: the purge clears them too. */
export const CARD_CHATS_SCHEMA = `CREATE TABLE IF NOT EXISTS artifact_card_chats (artifact TEXT NOT NULL, chat_id TEXT NOT NULL, PRIMARY KEY (artifact, chat_id))`;

/** Records that `chatId` holds a card naming the live artifact `id` (B-P4-18): its purge clears that chat's cards. */
export function cardIn(sql: SqlStorage, id: string | undefined, chatId: string): { ok: true; card: true } | ArtifactRefusal {
  if (!id || !chatId) return refuse("ARTIFACT_NOT_FOUND", "no such artifact, or no chat to raise its card in");
  sql.exec("INSERT OR IGNORE INTO artifact_card_chats (artifact, chat_id) VALUES (?, ?)", id, chatId);
  return { ok: true, card: true };
}

/** The fields of an `artifacts` row these read. */
export type Trashed = { id: string; slug: string; removed_at: number | null; purged_at: number | null };

/** What a purge needs of the record and of the Person that holds it. */
export interface PurgeDeps {
  sql: SqlStorage;
  bucket: ArtifactBucket;
  now: () => number;
  owner: string;
  key(id: string): string;
  versions(id: string): Array<{ bytes_key: string }>;
  schedules(id: string): string[];
  jobs?: { remove(id: string): Promise<unknown> };
  /** Clears a chat's cards and notices of `artifact` down to its id: its builds', and its share cards, named by `slug`. */
  forget?: (chatId: string, artifact: string, builds: string[], slug: string) => Promise<{ ok: boolean }>;
  /** Journals the purge of `id` as `by`. */
  purged(id: string, by: ArtifactActor): Promise<unknown>;
  /** The artifacts a purge holds: taken before its first wait, so a restore or a second purge of one is refused. */
  claims: Set<string>;
}

const refuse = (code: ArtifactRefusal["code"], reason: string): ArtifactRefusal => ({ ok: false, code, reason });

/**
 * A purged artifact's slug: a hash of its id and its old slug, which finds the old address and holds no name. It is
 * computed at once (four FNV-1a rounds), so a new artifact's slug is checked against every tombstone as it is made.
 */
export function tombSlug(id: string, slug: string): string {
  const text = `${id}\n${slug}`;
  let out = "";
  for (const seed of [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b]) {
    let h = seed >>> 0;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
    out += h.toString(16).padStart(8, "0");
  }
  return `purged-${out}`;
}

/** Whether `slug` was a purged artifact's: kept from new artifacts, so its old address still says it was purged. */
export function formerSlug(sql: SqlStorage, slug: string): boolean {
  return tombstoneOf(sql, slug) !== undefined;
}

/**
 * Why a reference finds no live artifact, said for the address and the card (B-P4-17): deleted and in the trash until
 * a time, which Restore can still undo; deleted for good once purged, or once its time in the trash ended (its removal
 * then may still be under way, and says so); or never the person's. A purged artifact's old slug is found by its
 * tombstone's hash of it.
 */
export async function missing(d: PurgeDeps, ref: string): Promise<ArtifactRefusal> {
  const key = String(ref ?? "");
  const r = d.sql.exec<Trashed>("SELECT id, slug, removed_at, purged_at FROM artifacts WHERE (id = ? OR slug = ?) AND removed_at IS NOT NULL", key, key).toArray()[0] ?? tombstoneOf(d.sql, key);
  if (r && r.purged_at === null && (r.removed_at as number) + TRASH_MS > d.now()) return refuse("ARTIFACT_DELETED", `${r.slug} was deleted; it is in the trash until ${new Date((r.removed_at as number) + TRASH_MS).toISOString()} and can be brought back until then`);
  if (r && r.purged_at === null) return refuse("ARTIFACT_PURGED", "it was deleted and its 30 days in the trash ended, so it cannot be brought back; removing what is left of it is not finished yet and is tried again");
  if (r) return refuse("ARTIFACT_PURGED", "it was deleted, and the trash no longer holds it");
  return refuse("ARTIFACT_NOT_FOUND", `no artifact of the person's is called ${key.slice(0, 80)}`);
}

/** The tombstone whose slug was `slug`, if one was. */
function tombstoneOf(sql: SqlStorage, slug: string): Trashed | undefined {
  return sql.exec<Trashed>("SELECT id, slug, removed_at, purged_at FROM artifacts WHERE purged_at IS NOT NULL").toArray().find((t) => t.slug === tombSlug(t.id, slug));
}

/**
 * The trash's cap (D-0028), run before every call: an artifact deleted `TRASH_DAYS` ago is purged, journaled as the
 * agent's, as a file's cap drop is (`files/versions.ts`), and purged versions' keys still in R2 are deleted. A failure
 * is logged and tried again by the next call, which goes on: the sweep never stands between the person and their
 * artifacts. Null, with nothing awaited, when nothing is due, so a call that marks an artifact does so before any wait.
 */
export function sweep(d: PurgeDeps): Promise<void> | null {
  const expired = d.sql.exec<Trashed>("SELECT id, slug, removed_at, purged_at FROM artifacts WHERE removed_at IS NOT NULL AND removed_at <= ? AND purged_at IS NULL", d.now() - TRASH_MS).toArray();
  if (!expired.length && !d.sql.exec("SELECT 1 FROM artifact_purge_keys LIMIT 1").toArray().length) return null;
  // A slug left by a rejection already wrote its `fault.caught` line where it was caught: only the others are told here.
  return purge(d, expired, "agent").then(
    ({ left, caught }) => void (left.length > caught && log("artifacts.sweep_left", { owner: d.owner, left: left.length - caught }, "error")),
    (err: unknown) => void log("artifacts.sweep_failed", { owner: d.owner, error: String((err as Error)?.name ?? "Error") }, "error"),
  );
}

/** What the trash shows (and `ref` alone, when given), purged as `by`: never what the person could not see in it. */
export async function empty(d: PurgeDeps, by: ArtifactActor, ref?: string): Promise<{ ok: true; purged: number } | ArtifactRefusal> {
  const rows = d.sql.exec<Trashed>(`SELECT id, slug, removed_at, purged_at FROM artifacts WHERE ${IN_TRASH}`, d.now() - TRASH_MS).toArray().filter((r) => ref === undefined || r.id === ref || r.slug === ref);
  const { purged, left } = await purge(d, rows, by);
  if (left.length) return refuse("ARTIFACT_UNAVAILABLE", `${purged} purged; ${left.join(", ")} were not, because a refresh job or a chat's card could not be cleared or another empty is still removing them; what was not removed stays in the trash, and the next empty tries again`);
  return { ok: true, purged };
}

/**
 * Purges artifacts from the trash for good, journaled `purge` as `by`. Each is claimed before the first wait. Its
 * refresh jobs go first, each schedule row with its job, then its chats' cards: one that cannot be cleared leaves the
 * artifact in the trash, so the next empty or sweep tries again. Then its rows go and the tombstone is written at once,
 * with its versions' keys listed, and the keys are deleted from R2; a key that could not be is left listed for the next
 * sweep. How many went, and the slugs that stayed.
 */
export async function purge(d: PurgeDeps, rows: Trashed[], by: ArtifactActor): Promise<{ purged: number; left: string[]; caught: number }> {
  const mine = rows.filter((r) => !d.claims.has(r.id));
  for (const r of mine) d.claims.add(r.id);
  const builds = d.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'artifact_builds'").one().n > 0;
  // One another purge holds is not this one's to report as done: it is named as left, whatever the other's outcome.
  const left: string[] = rows.filter((r) => !mine.includes(r)).map((r) => String(r.slug));
  let caught = 0;
  try {
    for (const r of mine) {
      // A build's end still on its way to its chat would land after the chat is cleared: the next empty or sweep purges it.
      const owed = builds && d.sql.exec("SELECT 1 FROM artifact_builds WHERE artifact = ? AND delivered_at IS NULL AND (notice IS NOT NULL OR state = 'stopped') LIMIT 1", r.id).toArray().length > 0;
      // The chats first: a job that then cannot go leaves the artifact restorable with its schedules, its cards named by id.
      const chats = owed ? "refused" : await forgetChats(d, r.id, builds);
      const cleared = chats === "ok" ? await removeJobs(d, r.id) : chats;
      if (cleared !== "ok") {
        left.push(String(r.slug));
        if (cleared === "caught") caught++;
        continue;
      }
      const tomb = tombSlug(r.id, r.slug);
      // From here to the tombstone nothing waits: the artifact is either whole in the trash or purged.
      for (const v of d.versions(r.id)) for (const k of [d.key(v.bytes_key), `${d.key(v.bytes_key)}.png`]) d.sql.exec("INSERT OR IGNORE INTO artifact_purge_keys (key, at) VALUES (?, ?)", k, d.now());
      for (const t of ["artifact_versions", "artifact_stores", "artifact_calls", "artifact_schedules", "artifact_card_chats", ...(builds ? ["artifact_builds"] : [])]) d.sql.exec(`DELETE FROM ${t} WHERE artifact = ?`, r.id);
      d.sql.exec("UPDATE artifacts SET slug = ?, name = '', live_version = NULL, pinned = 0, purged_at = ? WHERE id = ?", tomb, d.now(), r.id);
      await d.purged(r.id, by);
    }
  } finally {
    for (const r of mine) d.claims.delete(r.id);
  }
  for (const { key } of d.sql.exec<{ key: string }>("SELECT key FROM artifact_purge_keys ORDER BY at, key").toArray()) {
    if (await d.bucket.delete(key).then(() => true, () => false)) d.sql.exec("DELETE FROM artifact_purge_keys WHERE key = ?", key);
  }
  return { purged: rows.length - left.length, left, caught };
}

/** Whether a step of a purge went, was refused, or threw (`caught`, its `fault.caught` line written). */
type Cleared = "ok" | "refused" | "caught";

/**
 * Clears an artifact from each chat that holds its builds or raised a card naming it (its share's): its builds' cards
 * and notices, and its share cards, keep only its id. Not `ok` when one chat could not be.
 */
async function forgetChats(d: PurgeDeps, id: string, builds: boolean): Promise<Cleared> {
  if (!d.forget) return "ok";
  const byChat = new Map<string, string[]>();
  if (builds) for (const b of d.sql.exec<{ id: string; chat_id: string }>("SELECT id, chat_id FROM artifact_builds WHERE artifact = ? ORDER BY started_at, id", id).toArray()) byChat.set(b.chat_id, [...(byChat.get(b.chat_id) ?? []), b.id]);
  for (const c of d.sql.exec<{ chat_id: string }>("SELECT chat_id FROM artifact_card_chats WHERE artifact = ?", id).toArray()) byChat.set(c.chat_id, byChat.get(c.chat_id) ?? []);
  const { slug } = d.sql.exec<{ slug: string }>("SELECT slug FROM artifacts WHERE id = ?", id).one();
  for (const [chat, ids] of byChat) {
    const r = await d.forget(chat, id, ids, slug).catch((e: unknown) => { logCaughtFault("artifact.purge_forget", "ARTIFACT_UNAVAILABLE", e); return null; });
    if (!r?.ok) return r === null ? "caught" : "refused";
  }
  return "ok";
}

/** Removes an artifact's refresh jobs, each schedule row as its job goes; not `ok` when one could not be (one already gone counts as removed). */
async function removeJobs(d: PurgeDeps, id: string): Promise<Cleared> {
  for (const job of d.schedules(id)) {
    const r = (await d.jobs?.remove(job).catch((e: unknown) => { logCaughtFault("artifact.purge_job", "ARTIFACT_UNAVAILABLE", e); return null; })) as { ok?: boolean; code?: string } | null | undefined;
    if (r === null) return "caught";
    if (r && r.ok === false && r.code !== "JOB_UNKNOWN") return "refused";
    d.sql.exec("DELETE FROM artifact_schedules WHERE job = ?", job);
  }
  return "ok";
}

/**
 * Offboarding (`purgeWork`): every refresh job, version byte and preview, purged version's key still listed, and row of
 * the record, its builds among them. A job or a key that cannot be removed fails it, rather than clearing the only list
 * of what is left. How many artifacts there were.
 */
export async function offboard(d: PurgeDeps): Promise<number> {
  // An app's refresh jobs go first: left, they would call into the emptied record on every run.
  for (const job of d.sql.exec<{ job: string }>("SELECT job FROM artifact_schedules").toArray().map((r) => r.job)) {
    const r = (await d.jobs?.remove(job)) as { ok?: boolean; code?: string } | undefined;
    if (r && r.ok === false && r.code !== "JOB_UNKNOWN") throw new Error(`a refresh job could not be removed: ${r.code}`);
  }
  for (const v of d.sql.exec<{ bytes_key: string }>("SELECT bytes_key FROM artifact_versions").toArray()) {
    await d.bucket.delete(d.key(v.bytes_key));
    await d.bucket.delete(`${d.key(v.bytes_key)}.png`);
  }
  // A purged version's bytes a trash purge could not delete are listed only here: deleted before the list is cleared.
  for (const { key } of d.sql.exec<{ key: string }>("SELECT key FROM artifact_purge_keys").toArray()) await d.bucket.delete(key);
  const n = d.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM artifacts").one().n;
  // A build keeps the person's ask and directions word for word: offboarding takes them with the record.
  for (const t of ["artifact_versions", "artifact_stores", "artifact_calls", "artifact_schedules", "artifact_purge_keys", "artifact_card_chats", "artifacts", "artifact_builds"]) d.sql.exec(`DELETE FROM ${t}`);
  return Number(n);
}
