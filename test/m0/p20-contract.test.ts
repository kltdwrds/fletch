// The P20 contract checked against its own task files, as `p4-contract.test.ts` holds P4, while its work items land
// one PR at a time: every clause cites evidence, every written task file loads and matches its block and its
// `version_hash`, and the tasks not written yet are exactly the ones still waiting on their work items. A PR that writes
// a task file removes its id from `UNWRITTEN` and fills its hash.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkContract, parseContract, type TaskLoader } from "../support/contract.ts";
import { runnerHashes } from "../support/task-hashes.ts";
import { repoRoot } from "../support/temp-repo.ts";

const CONTRACT = "docs/plan-v2/contracts/P20-feed-ideas.md";
const text = () => readFileSync(join(repoRoot, CONTRACT), "utf8");
const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}-${String(i + 1).padStart(2, "0")}`);

/** The tasks whose files wait on a later work item (the contract's Scorecard section): the Feed and Ideas pages' (work item 2) and the tier-2 tasks (work item 3). */
const UNWRITTEN: string[] = ["T-P20-02", "T-P20-06", "T-P20-09", "T-P20-10", "T-P20-11", "T-P20-12"];

const disk: TaskLoader = {
  exists: (file) => existsSync(join(repoRoot, file)),
  load: async (file) => {
    const d = ((await import(join(repoRoot, file))) as { default?: { id?: string; clauses?: string[]; versionHash?: () => string } }).default;
    return d && typeof d.id === "string" && Array.isArray(d.clauses) && typeof d.versionHash === "function" ? { id: d.id, clauses: d.clauses } : null;
  },
};

describe("[P20] the P20 contract", () => {
  it("parses fourteen clauses and twelve tasks, each task with its file under test/evals/p20-feed-ideas/", () => {
    const c = parseContract(text());
    expect(c.clauses.map((x) => x.id)).toEqual(ids("B-P20", 14));
    expect(c.tasks.map((x) => x.id)).toEqual(ids("T-P20", 12));
    expect(c.tasks.every((t) => t.file?.startsWith("test/evals/p20-feed-ideas/") && t.file.endsWith(".task.ts"))).toBe(true);
  });

  it("maps each clause to the tasks that grade it", () => {
    const c = parseContract(text());
    expect(Object.fromEntries(c.clauses.map((x) => [x.id, x.tasks]))).toEqual({
      "B-P20-01": ["T-P20-01", "T-P20-02", "T-P20-09"],
      "B-P20-02": ["T-P20-01", "T-P20-02", "T-P20-09", "T-P20-10"],
      "B-P20-03": ["T-P20-03"],
      "B-P20-04": ["T-P20-02"],
      "B-P20-05": ["T-P20-02", "T-P20-03"],
      "B-P20-06": ["T-P20-02", "T-P20-04"],
      "B-P20-07": ["T-P20-02"],
      "B-P20-08": ["T-P20-05", "T-P20-10"],
      "B-P20-09": ["T-P20-06"],
      "B-P20-10": ["T-P20-07"],
      "B-P20-11": ["T-P20-06", "T-P20-07"],
      "B-P20-12": ["T-P20-04", "T-P20-06"],
      "B-P20-13": ["T-P20-06", "T-P20-07", "T-P20-11"],
      "B-P20-14": ["T-P20-08", "T-P20-12"],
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
