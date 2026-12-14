// T-P4-17's graders, planted: each run alters the viewer's markup, the trash's purge, or what it reaches, for the
// defect a grader names, and the task must then fail. A grader that a planted run passes protects nothing.
import { afterAll, describe, expect, it, vi } from "vitest";
import { executeTask } from "../../support/task.ts";
import task from "./dead-card-says-deleted.task.ts";
import { type P4Dead, p4DeadHarness } from "./harness-dead.ts";

vi.setConfig({ testTimeout: 120_000 });
const harnesses: Array<{ close(): Promise<void> }> = [];
const run = (seed?: (t: P4Dead) => void) => {
  const h = p4DeadHarness({ ...(seed ? { seed } : {}) });
  harnesses.push(h);
  return executeTask(task, h);
};
afterAll(async () => {
  for (const h of harnesses) await h.close();
});
/** The record's `empty`, replaced by `instead`, which may call the real one. */
const onEmpty = (instead: (t: P4Dead, base: () => Promise<unknown>) => Promise<unknown>) => (t: P4Dead) => {
  const base = t.artifacts.call.bind(t.artifacts);
  t.artifacts.call = async (c, requester, by) => (c.op === "empty" ? ((await instead(t, () => base(c, requester, by))) as never) : base(c, requester, by));
};

describe("[P4] T-P4-17's graders, planted", () => {
  it("the passing run passes", async () => {
    await expect(run()).resolves.toBeUndefined();
  });

  it("fails a deleted artifact's address that reads as a page to try again", async () => {
    const seed = (t: P4Dead) => {
      t.plant = { html: (h) => h.replace('code === "ARTIFACT_DELETED" ? ART.deleted', 'code === "ARTIFACT_DELETED" ? ART.unreadable') };
    };
    await expect(run(seed)).rejects.toThrow(/reads_as_not_built|says it was deleted/);
  });

  it("fails an empty trash that leaves the artifact restorable", async () => {
    await expect(run(onEmpty(async () => ({ ok: true, purged: 0 })))).rejects.toThrow(/restore_after_purge|offer nothing|refused ARTIFACT_PURGED/);
  });

  it("fails a purge that leaves the version bytes in R2", async () => {
    const seed = (t: P4Dead) => {
      (t.artifacts as unknown as { bucket: { delete: () => Promise<void> } }).bucket.delete = async () => {};
    };
    await expect(run(seed)).rejects.toThrow(/residue_after_purge|no version bytes remain/);
  });

  it("fails a purge that leaves the app's refresh job", async () => {
    const seed = (t: P4Dead) => {
      t.artifacts.jobs = { disable: (t.artifacts.jobs as NonNullable<P4Dead["artifacts"]["jobs"]>).disable, remove: async () => ({ ok: true }) };
    };
    // The job's id carries the slug, so the job left behind is also residue in the Person's job index.
    await expect(run(seed)).rejects.toThrow(/job_after_purge|refresh job is removed|canary is in no Person table/);
  });

  it("fails a purge that leaves the artifact's name on its card and notice in the chat", async () => {
    const seed = (t: P4Dead) => {
      t.artifacts.forget = async () => ({ ok: true });
    };
    await expect(run(seed)).rejects.toThrow(/residue_after_purge|no chat table/);
  });

  it("fails a purge that deletes the chat's cards", async () => {
    const purge = async (t: P4Dead, base: () => Promise<unknown>) => {
      t.w.chats.harness(t.chat as string).rows("DELETE FROM links");
      return base();
    };
    await expect(run(onEmpty(purge))).rejects.toThrow(/chat_messages_deleted|keeps its messages and both cards|after the trash is emptied/);
  });

  it("fails a Library Delete that does not ask first", async () => {
    const seed = (t: P4Dead) => {
      t.plant = { html: (h) => h.replace("confirmDialog(LART.deleteTitle, LART.deleteBody, {", "((_t, _b, a) => a.run())(LART.deleteTitle, LART.deleteBody, {") };
    };
    await expect(run(seed)).rejects.toThrow(/Delete asks first/);
  });
});
