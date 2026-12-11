// The P19 contract checked against its own task files (D-0042's confirmation), as `p17-contract.test.ts` holds P17, while its work items land
// one PR at a time: every clause cites evidence, every written task file loads and matches its block and its
// `version_hash`, and the tasks not written yet are exactly the ones still waiting on their work items. A PR that writes
// a task file removes its id from `UNWRITTEN` and fills its hash.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkContract, parseContract, type TaskLoader } from "../support/contract.ts";
import { runnerHashes } from "../support/task-hashes.ts";
import { repoRoot } from "../support/temp-repo.ts";

const CONTRACT = "docs/plan-v2/contracts/P19-business-contact.md";
const text = () => readFileSync(join(repoRoot, CONTRACT), "utf8");
const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}-${String(i + 1).padStart(2, "0")}`);

/** The tasks whose files wait on a later work item (the contract's Scorecard section): work items 2 and 3. */
const UNWRITTEN: string[] = ["T-P19-07", "T-P19-08", "T-P19-09", "T-P19-10", "T-P19-11", "T-P19-12"];

const disk: TaskLoader = {
  exists: (file) => existsSync(join(repoRoot, file)),
  load: async (file) => {
    const d = ((await import(join(repoRoot, file))) as { default?: { id?: string; clauses?: string[]; versionHash?: () => string } }).default;
    return d && typeof d.id === "string" && Array.isArray(d.clauses) && typeof d.versionHash === "function" ? { id: d.id, clauses: d.clauses } : null;
  },
};

describe("[P19] the P19 contract", () => {
  it("parses twelve clauses and twelve tasks, each task with its file under test/evals/p19-business-contact/", () => {
    const c = parseContract(text());
    expect(c.clauses.map((x) => x.id)).toEqual(ids("B-P19", 12));
    expect(c.tasks.map((x) => x.id)).toEqual(ids("T-P19", 12));
    expect(c.tasks.every((t) => t.file?.startsWith("test/evals/p19-business-contact/") && t.file.endsWith(".task.ts"))).toBe(true);
  });

  it("maps each clause to the tasks that grade it, every clause graded", () => {
    const c = parseContract(text());
    expect(Object.fromEntries(c.clauses.map((x) => [x.id, x.tasks]))).toEqual({
      "B-P19-01": ["T-P19-01", "T-P19-06"],
      "B-P19-02": ["T-P19-01", "T-P19-02"],
      "B-P19-03": ["T-P19-03"],
      "B-P19-04": ["T-P19-04"],
      "B-P19-05": ["T-P19-05"],
      "B-P19-06": ["T-P19-05", "T-P19-07"],
      "B-P19-07": ["T-P19-06", "T-P19-07"],
      "B-P19-08": ["T-P19-08", "T-P19-09"],
      "B-P19-09": ["T-P19-10"],
      "B-P19-10": ["T-P19-11"],
      "B-P19-11": ["T-P19-11"],
      "B-P19-12": ["T-P19-12"],
    });
    expect(c.tasks.filter((t) => t.tier === 2).map((t) => t.id)).toEqual(["T-P19-07", "T-P19-09", "T-P19-10", "T-P19-12"]);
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
