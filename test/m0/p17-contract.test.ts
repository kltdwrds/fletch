// The P17 contract checked against its own task files, as `p4-contract.test.ts` holds P4, while its work items land
// one PR at a time: every clause cites evidence, every written task file loads and matches its block and its
// `version_hash`, and the tasks not written yet are exactly the ones still waiting on their work items. A PR that writes
// a task file removes its id from `UNWRITTEN` and fills its hash.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkContract, parseContract, type TaskLoader } from "../support/contract.ts";
import { runnerHashes } from "../support/task-hashes.ts";
import { repoRoot } from "../support/temp-repo.ts";

const CONTRACT = "docs/plan-v2/contracts/P17-goals.md";
const text = () => readFileSync(join(repoRoot, CONTRACT), "utf8");
const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}-${String(i + 1).padStart(2, "0")}`);

/** The tasks whose files wait on a later work item (the contract's Scorecard section). */
const UNWRITTEN = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"].map((n) => `T-P17-${n}`);

const disk: TaskLoader = {
  exists: (file) => existsSync(join(repoRoot, file)),
  load: async (file) => {
    const d = ((await import(join(repoRoot, file))) as { default?: { id?: string; clauses?: string[]; versionHash?: () => string } }).default;
    return d && typeof d.id === "string" && Array.isArray(d.clauses) && typeof d.versionHash === "function" ? { id: d.id, clauses: d.clauses } : null;
  },
};

describe("[P17] the P17 contract", () => {
  it("parses thirteen clauses and twelve tasks, each task with its file under test/evals/p17-goals/", () => {
    const c = parseContract(text());
    expect(c.clauses.map((x) => x.id)).toEqual(ids("B-P17", 13));
    expect(c.tasks.map((x) => x.id)).toEqual(ids("T-P17", 12));
    expect(c.tasks.every((t) => t.file?.startsWith("test/evals/p17-goals/") && t.file.endsWith(".task.ts"))).toBe(true);
  });

  it("maps each clause to the tasks that grade it, and B-P17-09 to none (its open gap)", () => {
    const c = parseContract(text());
    expect(Object.fromEntries(c.clauses.map((x) => [x.id, x.tasks]))).toEqual({
      "B-P17-01": ["T-P17-01"],
      "B-P17-02": ["T-P17-02", "T-P17-03"],
      "B-P17-03": ["T-P17-03"],
      "B-P17-04": ["T-P17-10"],
      "B-P17-05": ["T-P17-04"],
      "B-P17-06": ["T-P17-06"],
      "B-P17-07": ["T-P17-07"],
      "B-P17-08": ["T-P17-05", "T-P17-11"],
      "B-P17-09": [],
      "B-P17-10": ["T-P17-09"],
      "B-P17-11": ["T-P17-08"],
      "B-P17-12": ["T-P17-02"],
      "B-P17-13": ["T-P17-12"],
    });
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
    const hashes = written.length ? runnerHashes(written.map((t) => t.file!)) : new Map<string, { hash: string }>();
    const hashOf = (t: (typeof tasks)[number]) => /version_hash: (.+)/.exec(lines.slice(t.line - 1, lines.findIndex((l, i) => i >= t.line && l.trim() === "")).join("\n"))?.[1];
    expect(written.map((t) => `${t.id} ${hashOf(t)}`)).toEqual(written.map((t) => `${t.id} ${hashes.get(t.file!)!.hash.slice(0, 12)}`));
    expect(tasks.filter((t) => UNWRITTEN.includes(t.id) && hashOf(t) !== "computed when the file is written").map((t) => t.id)).toEqual([]);
  });
});
