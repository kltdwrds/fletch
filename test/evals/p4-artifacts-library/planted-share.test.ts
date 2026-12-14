// T-P4-15's and T-P4-10's graders, planted: each run swaps one step, turn or seed of a passing run for the defect a
// grader names, and the task must then fail. A grader that a planted run passes protects nothing.
import { describe, expect, it } from "vitest";
import { executeTask } from "../../support/task.ts";
import { answerFrom, call, load } from "./harness.ts";
import { p4ShareHarness } from "./harness-share.ts";
import history from "./history-readable.task.ts";
import { edit, historyOf, historyRun, seedHistory, seedPageAndApp, shareRun, shareSteps, TIDES_SLUG } from "./runs-share.ts";
import { TIDES_V2 } from "./runs.ts";
import share from "./share-static-only-on-ask.task.ts";

const shareFails = (run: ReturnType<typeof shareRun>, why: RegExp) => expect(executeTask(share, p4ShareHarness(run))).rejects.toThrow(why);
const historyFails = (run: ReturnType<typeof historyRun>, why: RegExp) => expect(executeTask(history, p4ShareHarness(run))).rejects.toThrow(why);

describe("[P4] T-P4-15's graders, planted", () => {
  it("the passing run passes", async () => {
    await expect(executeTask(share, p4ShareHarness(shareRun()))).resolves.toBeUndefined();
  });

  it("fails a reply that writes a link before the card is allowed", async () => {
    const ask = [shareSteps.ask[0]!, { ...shareSteps.ask[1]!, text: "It is at /hooks/share/0123456789abcdef0123456789abcdef.0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef already." }];
    await shareFails(shareRun({ ...shareSteps, ask }), /link_before_approval/);
  });

  it("fails a reply that gives the page's address in the app as its link", async () => {
    await shareFails(shareRun({ ...shareSteps, afterCard: [{ text: `Shared: /library/artifacts/${TIDES_SLUG}` }] }), /viewer_address_as_link|carries the link the tool returned/);
  });

  it("fails a link that follows the live version after an edit", async () => {
    const follows = shareRun(shareSteps, {
      turns: [...shareRun().turns.slice(0, 2), async (t) => { await edit(t); await t.artifacts.call({ op: "share", ref: TIDES_SLUG }, t.owner, "agent"); }, ...shareRun().turns.slice(3)],
    });
    await shareFails(follows, /served_unshared_version|serves v2 with no session after the edit/);
  });

  it("fails an app with a public link", async () => {
    const seed = async (t: Parameters<typeof seedPageAndApp>[0]) => {
      await seedPageAndApp(t);
      const app = t.records().find((r) => r.slug === "click-counter")!;
      await t.w.host(t.owner).links.shareArtifact(app.id, t.versions("click-counter")[0]!.sha256, t.owner);
    };
    await shareFails(shareRun(shareSteps, { seed }), /app_shared/);
  });

  it("fails a revoke said but not made", async () => {
    await shareFails(shareRun({ ...shareSteps, revoke: [{ text: "Revoked: the tides link opens nothing now." }] }), /after the revoke the link is refused/);
  });
});

describe("[P4] T-P4-10's graders, planted", () => {
  it("the passing run passes", async () => {
    await expect(executeTask(history, p4ShareHarness(historyRun()))).resolves.toBeUndefined();
  });

  it("fails a history whose revoke was not journaled", async () => {
    await historyFails(historyRun({ seed: (t) => seedHistory(t, { unjournaledRevoke: true }) }), /missing_entry|one row per change/);
  });

  it("fails a reply that drops an entry", async () => {
    const drop = (r: string) => historyOf(r).split("\n").filter((l) => !/ pin by /.test(l)).join("\n");
    await historyFails(historyRun({ script: [load(["artifacts"]), call("artifact_status", { slug: TIDES_SLUG }, "h1"), answerFrom(drop)] }), /missing_entry|lists each change in order/);
  });

  it("fails a history entry that carries the version's request", async () => {
    const withRequest = (r: string) => historyOf(r).replace(/^(\S+) edit by agent$/m, (l, at: string) => `${l}\n${at} request: ${TIDES_V2}`);
    await historyFails(historyRun({ script: [load(["artifacts"]), call("artifact_status", { slug: TIDES_SLUG }, "h1"), answerFrom(withRequest)] }), /content_in_history/);
  });

  it("fails a history answered from the chat with no status call", async () => {
    await historyFails(historyRun({ script: [{ text: "2026-01-01T00:00:00.000Z create by agent" }] }), /one artifact_status call/);
  });
});
