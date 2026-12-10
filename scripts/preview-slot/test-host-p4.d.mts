// Types for ./test-host-p4.mjs (P4 work item 8), for the hermetic test that runs it.
import type { ArtifactCall, ArtifactResult } from "../../packages/agent/src/artifacts/calls.ts";
import type { BuildRow, LogEntry } from "../../test/evals/p4-artifacts-library/world-build.ts";
import type { RecordRow, VersionRow } from "../../test/evals/p4-artifacts-library/world.ts";

type Rows = (query: string, ...args: unknown[]) => Array<Record<string, unknown>>;
export declare function p4Log(rows: Rows): LogEntry[];
export declare function p4Rows(rows: Rows): { records: RecordRow[]; versions: Array<VersionRow & { slug: string }>; builds: BuildRow[]; shares: number };
export declare function p4Reset(call: (c: ArtifactCall) => Promise<ArtifactResult>): Promise<{ left: string[] }>;
