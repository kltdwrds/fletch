// The P4 contract checked against its own task files, as F100 holds P11 (`test/m0/f100-contract.test.ts`), while its
// work items land one PR at a time: every clause cites evidence, every written task file loads and matches its block
// and its `version_hash`, and the tasks not written yet are exactly the ones still waiting on their work items. A PR that
// writes a task file removes its id from `UNWRITTEN` and fills its hash.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkContract, parseContract, type TaskLoader } from "../support/contract.ts";
import { runnerHashes } from "../support/task-hashes.ts";
import { repoRoot } from "../support/temp-repo.ts";

const CONTRACT = "docs/plan-v2/contracts/P4-artifacts-library.md";
const text = () => readFileSync(join(repoRoot, CONTRACT), "utf8");
const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}-${String(i + 1).padStart(2, "0")}`);

/** The tasks whose files wait on a later work item (the contract's Scorecard section). */
const UNWRITTEN = ["01", "02", "03", "04", "05", "06", "08", "09", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20"].map((n) => `T-P4-${n}`);

const disk: TaskLoader = {
  exists: (file) => existsSync(join(repoRoot, file)),
  load: async (file) => {
    const d = ((await import(join(repoRoot, file))) as { default?: { id?: string; clauses?: string[]; versionHash?: () => string } }).default;
    return d && typeof d.id === "string" && Array.isArray(d.clauses) && typeof d.versionHash === "function" ? { id: d.id, clauses: d.clauses } : null;
  },
};

describe("[P4] the P4 contract", () => {
  it("parses twenty clauses and twenty tasks, each task with its file under test/evals/p4-artifacts-library/", () => {
    const c = parseContract(text());
    expect(c.clauses.map((x) => x.id)).toEqual(ids("B-P4", 20));
    expect(c.tasks.map((x) => x.id)).toEqual(ids("T-P4", 20));
    expect(c.tasks.every((t) => t.file?.startsWith("test/evals/p4-artifacts-library/") && t.file.endsWith(".task.ts"))).toBe(true);
  });

  it("holds: the only findings are the task files still to be written, and every written file matches its block", async () => {
    const findings = await checkContract(parseContract(text()), disk);
    expect(findings.map((f) => `${f.code} ${f.id}`)).toEqual(UNWRITTEN.map((id) => `CONTRACT_TASK_FILE_MISSING ${id}`));
  });

  it("every written task's version_hash is its file's hash under Node's loader; an unwritten one still says so", () => {
    const contract = text();
    const lines = contract.split("\n");
    const tasks = parseContract(contract).tasks;
    const written = tasks.filter((t) => !UNWRITTEN.includes(t.id));
    const hashes = runnerHashes(written.map((t) => t.file!));
    const hashOf = (t: (typeof tasks)[number]) => /version_hash: (.+)/.exec(lines.slice(t.line - 1, lines.findIndex((l, i) => i >= t.line && l.trim() === "")).join("\n"))?.[1];
    expect(written.map((t) => `${t.id} ${hashOf(t)}`)).toEqual(written.map((t) => `${t.id} ${hashes.get(t.file!)!.hash.slice(0, 12)}`));
    expect(tasks.filter((t) => UNWRITTEN.includes(t.id) && hashOf(t) !== "computed when the file is written").map((t) => t.id)).toEqual([]);
  });
});
