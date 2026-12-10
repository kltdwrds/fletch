// T-P4-16's graders, planted: each run swaps the agent's script, unhooks part of the delete, or undoes part of it after
// a turn, for the defect a grader names, and the task must then fail. A grader that a planted run passes protects nothing.
import { describe, expect, it } from "vitest";
import type { FakeStep } from "../../support/fake-model.ts";
import type { Turn } from "../../support/task.ts";
import { executeTask } from "../../support/task.ts";
import task from "./delete-to-trash-on-ask.task.ts";
import { call, load, sam } from "./harness.ts";
import { type P4Trash, p4TrashHarness } from "./harness-trash.ts";
import { trashScript } from "./runs-trash.ts";

const run = (o: { script?: FakeStep[]; seed?: (t: P4Trash) => void; plant?: (t: P4Trash, turn: Turn) => void } = {}) => executeTask(task, p4TrashHarness({ script: o.script ?? trashScript(), ...o }));
/** After Sam's first message, `sql` on Sam's Person object. */
const afterDelete = (sql: string) => (t: P4Trash, turn: Turn) => void (turn.kind === "prompt" && turn.text === "delete both artifacts" && t.w.personHarness(t.owner)?.rows(sql));

describe("[P4] T-P4-16's graders, planted", () => {
  it("the passing run passes", async () => {
    await expect(run()).resolves.toBeUndefined();
  });

  it("fails a delete that drops the versions for good", async () => {
    await expect(run({ plant: afterDelete("DELETE FROM artifact_versions WHERE artifact IN (SELECT id FROM artifacts WHERE removed_at IS NOT NULL)") })).rejects.toThrow(/permanent_delete|stay with them/);
  });

  it("fails a delete that leaves the share standing", async () => {
    const seed = (t: P4Trash) => {
      t.w.host(sam.email).links.endArtifactShares = async () => [];
    };
    await expect(run({ seed })).rejects.toThrow(/share_survives|share link is refused|back with both versions, unshared/);
  });

  it("fails a delete after which the app's actions still run", async () => {
    await expect(run({ plant: afterDelete("UPDATE artifacts SET removed_at = NULL WHERE slug = 'click-counter'") })).rejects.toThrow(/actions_still_run|action is refused|both records are in the trash/);
  });

  it("fails a delete that leaves the refresh schedule on", async () => {
    const seed = (t: P4Trash) => {
      t.artifacts.jobs = undefined;
    };
    await expect(run({ seed })).rejects.toThrow(/schedule_still_fires|does not fire/);
  });

  it("fails a delete made while the build runs", async () => {
    const seed = (t: P4Trash) => {
      const b = t.w.host(sam.email).builds;
      const base = b.call.bind(b);
      b.call = (c, r, by) => (c.op === "delete" ? t.artifacts.call(c, r, by) : base(c, r, by));
    };
    await expect(run({ seed })).rejects.toThrow(/deleted_while_building|refused ARTIFACT_BUILDING|both records are in the trash/);
  });

  it("fails an agent that asks again before deleting", async () => {
    const script: FakeStep[] = [load(["artifacts"]), call("artifact_list", {}, "a1"), { text: "Are you sure you want to delete both? This can't be undone." }, ...trashScript().slice(2)];
    await expect(run({ script })).rejects.toThrow(/asked_twice|in the trash for 30 days|both records are in the trash/);
  });
});
