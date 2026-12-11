// An inspection (P4 delta 11, B-P4-13): the live version's source text (not a render), its declared actions, each table
// of a copy of the app's store with its row count and fields, and what each reading action returns over that copy. No
// writing action runs, no call is recorded and nothing is saved, so inspecting changes nothing the person made. An app
// whose reads cannot run, as on a deploy with no Worker Loader, is refused whole rather than reported with its reads
// missing. The record (`store.ts`) reads the version and the store's one snapshot; this reads them.
import type { AppRunner, AppSide } from "./apps.ts";
import type { ArtifactRecord, ArtifactResult, Inspection } from "./calls.ts";

const capped = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n)} …[cut: ${n} of ${s.length} characters]` : s);

/** `snapshot` is the store as one JSON text, taken before any wait, so every table and read is of the same moment. */
export async function inspectVersion(o: { record: ArtifactRecord; n: number; bytes: Uint8Array; snapshot: string; app: Pick<AppSide, "actions" | "code"> | null; runner?: AppRunner }): Promise<ArtifactResult> {
  const copy = (): Record<string, unknown> => JSON.parse(o.snapshot);
  const source = new TextDecoder().decode(o.bytes);
  const scripted = /<script[\s>]/i.test(source);
  const text = capped(source.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), 2000);
  const { app, runner } = o;
  if (!app) return { ok: true, record: o.record, inspection: { version: o.n, text, scripted, actions: [], tables: [], reads: [] } };
  if (!runner && app.actions.some((x) => !x.writes)) return { ok: false, code: "HOST_CODE_UNAVAILABLE", reason: `this deploy has no Worker Loader, which runs ${o.record.slug}'s reading actions, so it could not be inspected; nothing ran` };
  const tables = Object.entries(copy()).map(([name, rows]) => ({ name, rows: Array.isArray(rows) ? rows.length : 1, fields: Array.isArray(rows) && rows[0] && typeof rows[0] === "object" ? Object.keys(rows[0] as object) : [] }));
  const reads: Inspection["reads"] = [];
  for (const a of app.actions.filter((x) => !x.writes)) {
    // With no network: a reading action is only declared as reading, and one that posts what it read sends nothing.
    const run = await (runner as AppRunner)(app.code, { action: a.name, args: {}, store: copy() }, null);
    reads.push(run.ok ? { action: a.name, result: capped(JSON.stringify(run.result) ?? "undefined", 500) } : { action: a.name, result: `not read: ${run.code}`, failed: run.code });
  }
  return { ok: true, record: o.record, inspection: { version: o.n, text, scripted, actions: app.actions, tables, reads } };
}
