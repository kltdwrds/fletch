// The `artifacts` namespace (P4, delta 1 and 3): the agent reads an artifact's record back instead of answering from
// the chat (B-P4-07) and lists everything the person has made, P13's audio pieces included (delta 12); the record is the
// owner's `Person` object's (`store.ts`). The record's restore (B-P4-09) is not offered to the agent until T-P4-09
// grades a restore made unasked or rebuilt by an edit, which needs the viewer (item 3) and an app's saved count (item 5).
import { Type } from "@earendil-works/pi-ai";
import type { Namespace, ToolSpec } from "../tools/registry.ts";
import type { ArtifactRecord, ArtifactResult, ArtifactsApi, ArtifactStatus } from "./store.ts";

const RefParams = Type.Object({ slug: Type.String({ description: "The artifact's slug, or its id, from artifact_list." }) });
const ListParams = Type.Object({});

const text = (t: string, details: Record<string, unknown> = {}) => ({ content: [{ type: "text" as const, text: t }], details });
const fail = (code: string, reason: string): never => {
  throw new Error(`${code}: ${reason}`);
};
const iso = (at: number) => new Date(at).toISOString();

/** One record's line, as `artifact_list` gives it. */
export const recordLine = (r: ArtifactRecord) => `${r.slug ?? r.id}: ${r.kind}, "${r.name}", id ${r.id}${r.pinned ? ", pinned" : ""}, updated ${iso(r.updatedAt)}`;

/** The whole record, as `artifact_status` gives it: fields, versions newest first with their requests, then the history. */
export function statusText(s: ArtifactStatus): string {
  const head = [
    `id: ${s.id}`,
    ...(s.slug ? [`slug: ${s.slug}`] : []),
    `name: ${s.name}`,
    `kind: ${s.kind}`,
    `owner: ${s.owner}`,
    `share: ${s.shared ? "shared" : "not shared"}`,
    `pinned: ${s.pinned ? "yes" : "no"}`,
    `created: ${iso(s.createdAt)}`,
    `updated: ${iso(s.updatedAt)}`,
    `live version: ${s.liveVersion === null ? (s.slug ? "none (no build has been verified)" : "not versioned") : `v${s.liveVersion}`}`,
  ];
  const versions = s.versions.map((v) => `v${v.n}${v.live ? " (live)" : ""}: verified ${iso(v.verifiedAt)}, build ${v.build}, ${v.size} bytes; request: ${v.request}`);
  const history = s.history.map((h) => `${iso(h.at)} ${h.action} by ${h.actor}`);
  return [...head, `versions (newest first): ${versions.length ? `\n${versions.join("\n")}` : "none"}`, `history (oldest first${s.unjournaled ? `; INCOMPLETE: ${s.unjournaled} change(s) the journal did not take are missing` : ""}): ${history.length ? `\n${history.join("\n")}` : "none"}`].join("\n");
}

/** The namespace for the owner's chat over their record on their `Person` object. */
export function artifactsNamespace(api: ArtifactsApi, person: string): Namespace {
  const run = async (c: Parameters<ArtifactsApi["call"]>[0]): Promise<Exclude<ArtifactResult, { ok: false }>> => {
    const r = await api.call(c, person, "agent");
    return r.ok ? r : fail(r.code, r.reason);
  };
  const list: ToolSpec<typeof ListParams> = {
    name: "artifact_list",
    kind: "observation",
    label: "List artifacts",
    description: "List everything the person has made: web pages and apps, and audio pieces, each with its slug or id, kind and name. Answer \"what have I made\" from this, never from the chat.",
    parameters: ListParams,
    execute: async () => {
      const r = (await run({ op: "list" })) as { artifacts: ArtifactRecord[] };
      return text(r.artifacts.length ? r.artifacts.map(recordLine).join("\n") : "The person has made no artifacts.", { artifacts: r.artifacts.map((a) => ({ id: a.id, kind: a.kind, name: a.name })) });
    },
  };
  const status: ToolSpec<typeof RefParams> = {
    name: "artifact_status",
    kind: "observation",
    label: "Read an artifact's record",
    description: "Read one artifact's whole record: id, slug, name, kind, owner, share state, times, its versions newest first with the request that made each, and its history. Answer questions about an artifact from this, never from the chat.",
    parameters: RefParams,
    execute: async (_id, p) => {
      const { status: s } = (await run({ op: "status", ref: p.slug })) as { status: ArtifactStatus };
      return text(statusText(s), { id: s.id, slug: s.slug, liveVersion: s.liveVersion, versions: s.versions.map((v) => v.n) });
    },
  };
  return { name: "artifacts", description: "the web pages, apps and audio pieces the person has made: list them, read one's record, versions and history", deferral: "names", tools: [list, status] as ToolSpec[] };
}
