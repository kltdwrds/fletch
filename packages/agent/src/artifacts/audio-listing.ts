// P13's audio pieces read as artifacts (P4 delta 12): each `audio_items` row of the Person object is an artifact of kind
// `audio` or `episode`, listed through the record's shared fields, and deleted by P13's own removal to the person's
// `trash/`, with no expiry. The rows stay in P13's table; the record (`store.ts`) reads them here.
import type { ArtifactRecord, ArtifactRefusal, ArtifactResult } from "./calls.ts";

export type AudioRow = { id: string; kind: "audio" | "episode"; path: string; created_at: number };

/** P13's live audio pieces, filtered by `where`; none before its table exists on this object. */
export function audioPieces(sql: SqlStorage, where = "", ...args: SqlStorageValue[]): AudioRow[] {
  const has = sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'audio_items'").one().n > 0;
  return has ? sql.exec<AudioRow>(`SELECT id, kind, path, created_at FROM audio_items WHERE removed_at IS NULL ${where} ORDER BY created_at, id`, ...args).toArray() : [];
}

/** An audio piece through the shared fields: its file's name, the object's owner, no slug, versions or pin. */
export function audioRecord(a: AudioRow, owner: string): ArtifactRecord {
  return { id: a.id, slug: null, name: a.path.split("/").pop() ?? a.path, kind: a.kind, owner, pinned: false, shared: false, liveVersion: null, createdAt: a.created_at, updatedAt: a.created_at };
}

/** Deletes an audio piece by P13's removal (`remove`); null when `id` names none, so the caller says why not. */
export function audioDelete(sql: SqlStorage, owner: string, id: string, remove?: (id: string) => Promise<{ ok: true } | { ok: false; reason: string }>): Promise<ArtifactResult> | null {
  const a = audioPieces(sql, "AND id = ?", id)[0];
  if (!a) return null;
  const refused = (reason: string): ArtifactRefusal => ({ ok: false, code: "ARTIFACT_UNAVAILABLE", reason });
  if (!remove) return Promise.resolve(refused("this deploy cannot remove an audio piece here, so nothing was deleted"));
  return remove(a.id).then((x) => (x.ok ? { ok: true, record: audioRecord(a, owner), trash: { until: null, sharesEnded: 0, schedules: [] } } : refused(`the audio piece was not removed: ${x.reason}`)));
}
