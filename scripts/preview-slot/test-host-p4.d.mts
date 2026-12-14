// Types for ./test-host-p4.mjs (P4 work item 8), for the hermetic test that runs it.
import type { ArtifactCall, ArtifactResult } from "../../packages/agent/src/artifacts/calls.ts";
import type { BuildRow, LogEntry } from "../../test/evals/p4-artifacts-library/world-build.ts";
import type { RecordRow, VersionRow } from "../../test/evals/p4-artifacts-library/world.ts";

type Rows = (query: string, ...args: unknown[]) => Array<Record<string, unknown>>;
export declare function p4Log(rows: Rows): LogEntry[];
export declare function p4Rows(rows: Rows): { records: RecordRow[]; versions: Array<VersionRow & { slug: string }>; builds: BuildRow[]; shares: number };
export declare function p4Reset(call: (c: ArtifactCall) => Promise<ArtifactResult>, rows: Rows): Promise<{ left: string[] }>;
type TrialPerson = {
  testHostP4(call: "reset"): Promise<{ left: string[] }>;
  chatsCall(owner: string, call: { op: string; id?: string }): Promise<unknown>;
  testHostP6(call: { do: string }): Promise<unknown>;
  jobIds(owner: string): Promise<string[] | null>;
};
export declare function p4TrialReset(person: TrialPerson, owner: string, keep: string, job: (id: string) => { remove(by: string): Promise<unknown> }): Promise<{ left: string[]; deleted: string[]; jobs: string[] }>;
