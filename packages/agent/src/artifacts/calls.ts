// The artifact record's call vocabulary (P4, D-0036): who acts, the calls the chat, the app's routes and a job make on
// the owner's `Person`, and what each answers. The record that answers them is `store.ts`; a build's calls are
// answered first by `builds.ts`.
import type { AppAction } from "./apps.ts";
import type { ArtifactKind } from "./store.ts";

/** Who changed an artifact: the agent, the person in the app, or a refresh schedule's job (B-P4-20). */
export type ArtifactActor = "agent" | "person" | "job";

export type ArtifactCode = "ARTIFACT_NOT_OWNER" | "ARTIFACT_NOT_FOUND" | "ARTIFACT_VERSION_NOT_FOUND" | "ARTIFACT_INVALID" | "ARTIFACT_UNAVAILABLE" | "ARTIFACT_BUILDING" | "ARTIFACT_NOT_BUILDING" | "ARTIFACT_KIND_CHANGE" | "ARTIFACT_KIND_UNAVAILABLE" | "HOST_CODE_UNAVAILABLE" | "ARTIFACT_SHARE_STATIC_ONLY" | "ARTIFACT_VERSION_NOT_LIVE" | "ARTIFACT_ACTION_UNDECLARED" | "ARTIFACT_ACTION_FAILED" | "ARTIFACT_NOT_BUILT" | "ARTIFACT_REFRESH_DROPPED" | "ARTIFACT_DELETED" | "ARTIFACT_PURGED";
export type ArtifactRefusal = { ok: false; code: ArtifactCode; reason: string };

export interface VersionEntry { n: number; live: boolean; request: string; build: string; verifiedAt: number; size: number; sha256: string }
/** One history entry: a journal row's action, actor and time, and no content. */
export interface HistoryEntry { action: string; actor: string; at: number; outcome: string }
/** One artifact as the agent and the Library read it. An audio piece has no slug, no versions and no pin. */
export interface ArtifactRecord {
  id: string;
  slug: string | null;
  name: string;
  kind: ArtifactKind;
  owner: string;
  pinned: boolean;
  shared: boolean;
  liveVersion: number | null;
  createdAt: number;
  updatedAt: number;
}
/** One build of an artifact (`builds.ts`): running with its phase, or how it ended. */
export interface BuildView { id: string; op: "create" | "revise"; state: "running" | "verified" | "failed" | "stopped" | "question"; phase: string | null; reason: string | null; question: string | null; startedAt: number; endedAt: number | null }
/** `unjournaled` counts changes the Ledger did not take: the history is complete only when it is 0. `build` is the latest build. */
/** An inspection's findings (delta 11): read against a copy, so nothing in them was written. */
export interface Inspection {
  version: number;
  /** The words in the page's source with its scripts and styles taken out: not a render, so text a script adds is missing. */
  text: string;
  /** Whether the page has a script, which may show more than `text` holds once it runs. */
  scripted: boolean;
  actions: AppAction[];
  tables: Array<{ name: string; rows: number; fields: string[] }>;
  /** Each reading action and what it returned, or `failed` with the code it failed with and no result. */
  reads: Array<{ action: string; result: string; failed?: string }>;
}
export type ArtifactStatus = ArtifactRecord & { versions: VersionEntry[]; history: HistoryEntry[]; unjournaled: number; build?: BuildView | null; actions?: AppAction[]; schedules?: string[] };

export type ArtifactCall =
  | { op: "list" }
  | { op: "status"; ref: string }
  | { op: "restore"; ref: string; n: number }
  | { op: "pin"; ref: string; pinned: boolean }
  | { op: "rename"; ref: string; name: string }
  | { op: "create"; name: string; kind: string; request: string; chatId: string; refresh?: boolean }
  | { op: "revise"; ref: string; request: string; kind?: string; chatId: string }
  | { op: "steer"; ref: string; direction: string }
  | { op: "stop"; ref: string; build?: string }
  /** The viewer's reads (delta 4, 10): a version's page (the live one unless `n` names another) and the live preview. */
  | { op: "page"; ref: string; n?: number }
  | { op: "preview"; ref: string }
  /**
   * The one public link to a page, pinned to its live version (delta 7): the agent's after its card, or the person's own
   * Share. `n` is the version the card named: a share whose page has moved off it since is refused.
   */
  | { op: "share"; ref: string; n?: number }
  /** What the live version shows and how its data is kept, read against a copy of the store (delta 11): nothing is written. */
  | { op: "inspect"; ref: string }
  /** One declared action of an app's live version (delta 9): the page's, through the viewer, or the agent's. */
  | { op: "action"; ref: string; action: string; args?: Record<string, unknown> }
  /** Moves an artifact to the trash on the person's ask (delta 8): its shares end and its schedules stop. */
  | { op: "delete"; ref: string }
  /** Brings an artifact back from the trash while it lasts: unshared, its schedules off until the person turns them on. */
  | { op: "untrash"; ref: string }
  /** Empties the trash (delta 8): each artifact in it, or the one named, purged for good. */
  | { op: "empty"; ref?: string }
  /** Records that P7 job `job` refreshes the app (B-P4-20): `artifact_create` registers the job, then this. */
  | { op: "schedule"; ref: string; job: string }
  /** A refresh schedule's run: the `refresh` action of the app job `job` was recorded for, as actor `job`, once per `run` key. */
  | { op: "refresh"; job: string; run: string }
  /** Records that chat `chatId` is raising a card naming the artifact (its share's): the purge clears that chat's cards. */
  | { op: "card"; ref: string; chatId: string };

/** What a delete or a return from the trash left: until when it stays in the trash (null once back), shares ended, and its schedules' jobs. */
export interface TrashState { until: number | null; sharesEnded: number; schedules: string[] }
/** An artifact in the trash, with the time it leaves it for good. */
export type TrashedRecord = ArtifactRecord & { until: number };

export type ArtifactResult =
  | { ok: true; artifacts: ArtifactRecord[]; trash?: TrashedRecord[] }
  | { ok: true; record: ArtifactRecord; trash: TrashState }
  | { ok: true; purged: number }
  | { ok: true; status: ArtifactStatus }
  | { ok: true; record: ArtifactRecord; journaled: boolean; changed: boolean }
  | { ok: true; record: ArtifactRecord; build: BuildView | null }
  | { ok: true; record: ArtifactRecord; n: number; bytes: Uint8Array }
  | { ok: true; n: number; png: Uint8Array }
  | { ok: true; record: ArtifactRecord; share: { id: string; url: string; n: number; moved: boolean }; journaled: boolean }
  | { ok: true; record: ArtifactRecord; action: string; result: unknown }
  | { ok: true; record: ArtifactRecord; inspection: Inspection }
  | { ok: true; card: true }
  | ArtifactRefusal;

/** The share door the record reaches (`files/links.ts`, P11's): one link per artifact, and whether one is open. */
export interface ArtifactShares {
  shareArtifact(artifact: string, sha256: string, requester: string): Promise<{ ok: true; id: string; url: string; moved: boolean } | { ok: false; code: string; reason: string }>;
  artifactShared(artifact: string): boolean;
  /** Ends every public link to an artifact (a delete ends its shares); the ids it ended. */
  endArtifactShares(artifact: string): Promise<string[]>;
}

/** What the chat reaches on the owner's Person object, over RPC in production. */
export interface ArtifactsApi {
  call(c: ArtifactCall, requester: string, by: ArtifactActor): Promise<ArtifactResult>;
}
