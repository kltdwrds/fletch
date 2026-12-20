// The P21 contract checked against its own task files, as `p20-contract.test.ts` holds P20: every clause cites evidence
// or is attested, every task file loads and matches its block and its `version_hash`.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkContract, parseContract, type TaskLoader } from "../support/contract.ts";
import { runnerHashes } from "../support/task-hashes.ts";
import { repoRoot } from "../support/temp-repo.ts";

const CONTRACT = "docs/plan-v2/contracts/P21-chat-core.md";
const text = () => readFileSync(join(repoRoot, CONTRACT), "utf8");
const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}-${String(i + 1).padStart(2, "0")}`);

/** Every task is written. */
const UNWRITTEN: string[] = [];

const disk: TaskLoader = {
  exists: (file) => existsSync(join(repoRoot, file)),
  load: async (file) => {
    const d = ((await import(join(repoRoot, file))) as { default?: { id?: string; clauses?: string[]; versionHash?: () => string } }).default;
    return d && typeof d.id === "string" && Array.isArray(d.clauses) && typeof d.versionHash === "function" ? { id: d.id, clauses: d.clauses } : null;
  },
};

describe("[P21] the P21 contract", () => {
  it("parses four clauses and five tasks, each task with its file under test/evals/p21-chat-core/", () => {
    const c = parseContract(text());
    expect(c.clauses.map((x) => x.id)).toEqual(ids("B-P21", 4));
    expect(c.tasks.map((x) => x.id)).toEqual(ids("T-P21", 5));
    expect(c.tasks.every((t) => t.file?.startsWith("test/evals/p21-chat-core/") && t.file.endsWith(".task.ts"))).toBe(true);
  });

  it("maps each clause to the tasks that grade it", () => {
    const c = parseContract(text());
    expect(Object.fromEntries(c.clauses.map((x) => [x.id, x.tasks]))).toEqual({
      "B-P21-01": ["T-P21-01"],
      "B-P21-02": ["T-P21-02"],
      "B-P21-03": ["T-P21-03"],
      "B-P21-04": ["T-P21-04", "T-P21-05"],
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
