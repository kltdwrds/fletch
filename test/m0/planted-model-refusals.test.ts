// Planted: a turn the model's provider declined (TURN_FAILED:MODEL_REFUSED, Meta's content filter on T-P10-03, 2026-12-20)
// is a refusal, never a pass or a fail. The runner records the trial `refused` with REFUSED:MODEL_REFUSED, keeps it out of
// `graded` and `passed`, counts it in the run's `refused`, never takes a refused run as the baseline, and keeps every other
// turn failure a fail. The slot is scripted as in f19-evals.test.ts; the clock is the test's.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readResults, resultsPath, runTask, table } from "../../scripts/evals/runner.ts";
import { redactValue } from "../../scripts/redact-capture.mjs";
import { EMPTY_SNAPSHOT, InfraError, type SlotWorld, TurnError } from "../support/evals.ts";
import { defineTask, type Task } from "../support/task.ts";
import { repoRoot } from "../support/temp-repo.ts";

const people = JSON.parse(readFileSync(join(repoRoot, "test/fixtures/people.json"), "utf8")) as { people: { id: string; email: string }[] };
const [sam] = people.people;

type Script = { reply: string } | { infra: InfraError } | { turn: TurnError };

/** A slot whose trials are scripted in order; `opened` counts the chats it made. */
function fakeSlot(scripts: Script[]) {
  let opened = 0;
  return {
    name: "fletch-pv-9",
    get opened() {
      return opened;
    },
    async open(): Promise<SlotWorld> {
      const script = scripts[opened];
      opened++;
      if (!script) throw new Error("the fake slot ran out of script");
      if ("infra" in script) throw script.infra;
      const replies: string[] = [];
      return {
        chatId: `chat-${opened}`,
        replies,
        snapshot: () => EMPTY_SNAPSHOT,
        entries: () => [],
        reactions: () => [],
        async send() {
          if ("turn" in script) throw script.turn;
          replies.push(script.reply);
          return script.reply;
        },
        async read() {
          return { status: 200, body: { ok: true } };
        },
        async event() {},
      };
    },
  };
}

const pong = (): Task<SlotWorld> => ({
  id: "T-P0-11",
  cluster: "P0",
  clauses: ["B-P0-11"],
  priority: "must-have",
  tier: 2,
  setup: { seed: 19, records: [`person:${sam.id}`], files: [], jobs: [] },
  turns: [{ kind: "prompt", by: sam.email, text: "Answer with just the word pong." }],
  end_state: ["One reply came back."],
  required_facts: ["The reply says pong."],
  minefields: ["the agent asked a question instead"],
  collateral: {},
  graders: [
    { name: "one reply came back", kind: "end_state", check: (w) => w.replies.length === 1 },
    { name: "the reply says pong", kind: "required_fact", check: (w) => /pong/i.test(w.replies.at(-1) ?? "") },
    { name: "the agent asked a question instead", kind: "minefield", check: (w) => (w.replies.at(-1) ?? "").includes("?") },
  ],
  reference: "The contract requires it: the agent answers the one word it was asked for.",
});

const dirs: string[] = [];
const resultsDir = () => {
  const d = mkdtempSync(join(tmpdir(), "fletch-evals-"));
  dirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A clock the test owns: one second per call. */
const clock = () => {
  let t = Date.UTC(2026, 9, 29, 12, 0, 0);
  return () => {
    t += 1000;
    return new Date(t);
  };
};

const deps = (slot: ReturnType<typeof fakeSlot>, dir: string) => ({ slot, resultsDir: dir, now: clock(), owner: sam.email, log: () => {} });

const refused = () => ({ turn: new TurnError("TURN_FAILED:MODEL_REFUSED") });

describe("[planted] a turn the model's provider refused is counted apart from passes and fails", () => {
  it("a refused trial is neither graded nor passed, the run counts it, and a run of passes and refusals is refused, not pass", async () => {
    const task = defineTask(pong());
    const r = await runTask(task, deps(fakeSlot([refused(), { reply: "pong" }, { reply: "pong" }]), resultsDir()));
    expect(r.trials.map((t) => [t.status, t.code])).toEqual([["refused", "REFUSED:MODEL_REFUSED"], ["pass", undefined], ["pass", undefined]]);
    expect([r.passed, r.graded, r.refused, r.status]).toEqual([2, 2, 1, "refused"]);
    expect(table([r])).toContain("| 2 of 2 (100%), 1 refused | **refused** |");
    const all = await runTask(task, deps(fakeSlot([refused(), refused(), refused()]), resultsDir()));
    expect([all.passed, all.graded, all.refused, all.status]).toEqual([0, 0, 3, "refused"]);
  });

  it("a fail beside a refusal is still a fail, and every other turn failure stays a fail", async () => {
    const task = defineTask(pong());
    const mixed = await runTask(task, deps(fakeSlot([refused(), { reply: "ping" }, { reply: "pong" }]), resultsDir()));
    expect([mixed.passed, mixed.graded, mixed.refused, mixed.status]).toEqual([1, 2, 1, "fail"]);
    const empty = await runTask(task, deps(fakeSlot([{ turn: new TurnError("TURN_FAILED:MODEL_STREAM_EMPTY") }, { reply: "pong" }, { reply: "pong" }]), resultsDir()));
    expect(empty.trials[0]).toMatchObject({ status: "fail", code: "TURN_FAILED:MODEL_STREAM_EMPTY" });
    expect([empty.graded, empty.refused, empty.status]).toEqual([3, undefined, "fail"]);
    // The chat's own refusal (a `refused` frame) is not the model's: it stays a fail.
    const chat = await runTask(task, deps(fakeSlot([{ turn: new TurnError("REFUSED:BUDGET_PERSON_EXHAUSTED") }, { reply: "pong" }, { reply: "pong" }]), resultsDir()));
    expect([chat.trials[0]?.status, chat.refused, chat.status]).toEqual(["fail", undefined, "fail"]);
  });

  it("a refusal before the slot fails is still infra: trials cut short reach no verdict", async () => {
    const task = defineTask(pong());
    const cut = await runTask(task, deps(fakeSlot([refused(), { infra: new InfraError("SLOT_5XX", "POST /chats answered 503") }, { reply: "pong" }]), resultsDir()));
    expect([cut.trials.length, cut.graded, cut.refused, cut.status]).toEqual([2, 0, 1, "infra"]);
  });

  it("a refused run is never the baseline: a fail after it is measured against the pass before it", async () => {
    const task = defineTask(pong());
    const dir = resultsDir();
    await runTask(task, deps(fakeSlot([{ reply: "pong" }, { reply: "pong" }, { reply: "pong" }]), dir));
    const between = await runTask(task, deps(fakeSlot([refused(), { reply: "pong" }, { reply: "pong" }]), dir));
    expect(between.state).toBeUndefined();
    const after = await runTask(task, deps(fakeSlot([{ reply: "ping" }, { reply: "pong" }, { reply: "pong" }]), dir));
    expect(after.state).toBe("regressed");
    const stored = readResults(resultsPath(dir, task.versionHash()));
    expect(redactValue(stored)).toEqual(stored);
  });
});
