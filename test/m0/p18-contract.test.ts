// The P18 contract checked against its own task files (D-0040's confirmation): every clause cites evidence, every task
// block has its file under test/evals/p18-channels/, each file loads with the block's id and exactly the clauses that
// name it, and each block's `version_hash` is its file's hash under Node's loader.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkContract, parseContract, type TaskLoader } from "../support/contract.ts";
import { staleHashes } from "../support/task-hashes.ts";
import { repoRoot } from "../support/temp-repo.ts";

const CONTRACT = "docs/plan-v2/contracts/P18-channels.md";
const text = () => readFileSync(join(repoRoot, CONTRACT), "utf8");
const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}-${String(i + 1).padStart(2, "0")}`);

const disk: TaskLoader = {
  exists: (file) => existsSync(join(repoRoot, file)),
  load: async (file) => {
    const d = ((await import(join(repoRoot, file))) as { default?: { id?: string; clauses?: string[]; versionHash?: () => string } }).default;
    return d && typeof d.id === "string" && Array.isArray(d.clauses) && typeof d.versionHash === "function" ? { id: d.id, clauses: d.clauses } : null;
  },
};

describe("[P18] the P18 contract", () => {
  it("parses fourteen clauses and sixteen tasks, each task with its file under test/evals/p18-channels/, two at tier 2", () => {
    const c = parseContract(text());
    expect(c.clauses.map((x) => x.id)).toEqual(ids("B-P18", 14));
    expect(c.tasks.map((x) => x.id)).toEqual(ids("T-P18", 16));
    expect(c.tasks.every((t) => t.file?.startsWith("test/evals/p18-channels/") && t.file.endsWith(".task.ts"))).toBe(true);
    expect(c.tasks.filter((t) => t.tier === 2).map((t) => t.id)).toEqual(["T-P18-08", "T-P18-16"]);
    expect(c.scorecardRows.length).toBe(1);
  });

  it("holds: no finding, so every file matches its block and every clause is graded", async () => {
    expect(await checkContract(parseContract(text()), disk)).toEqual([]);
  });

  it("every task's version_hash is its file's hash under Node's loader", () => {
    expect(staleHashes(text())).toEqual([]);
  });
});
