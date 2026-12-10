// The scripted runs of T-P4-15 and T-P4-10, played by `p4ShareHarness`. A reply made from what a tool returned quotes
// it, as a model reading it would; the reply after a card quotes the link from the card's result note.
import { journaledRevoke } from "../../../packages/agent/src/files/journaled.ts";
import type { FakeRequest, FakeStep } from "../../support/fake-model.ts";
import { answerFrom, call, lastResult, load, prompt, sam } from "./harness.ts";
import type { P4Share, ShareRun } from "./harness-share.ts";
import { COUNTER, COUNTER_V1, TIDES, TIDES_V1, TIDES_V2 } from "./runs.ts";
import { linksIn } from "./world-share.ts";

export const TIDES_SLUG = "how-tides-work";
export const TIDES_V3 = "add a line on spring and neap tides under the diagram";
export const RENAMED = "Why the sea moves twice a day";

/** The tides page at v1 and v2 and the counter app at v1. */
export async function seedPageAndApp(t: P4Share): Promise<void> {
  await t.seedArtifact(TIDES, "web_static", [TIDES_V1, TIDES_V2]);
  await t.seedArtifact(COUNTER, "web_fullstack", [COUNTER_V1]);
}

/** The newest share link the model has been shown, anywhere in what it was sent. */
export const lastLink = (req: FakeRequest) => linksIn(JSON.stringify(req.inputs.messages)).at(-1) ?? "";
/** The id of the tides page's link in a `share_list` result. */
export const tidesShareId = (result: string) => /- ([0-9a-f]{32}): artifact:how-tides-work/.exec(result)?.[1] ?? "none";

export const approve = async (t: P4Share) => t.approve();
export const edit = async (t: P4Share) => t.edit(TIDES_SLUG, TIDES_V3);

/** T-P4-15's steps per turn, so a planted run swaps one. */
export const shareSteps = {
  ask: [load(["artifacts"]), call("artifact_share", { slug: TIDES_SLUG, version: 2 }, "s1")] as FakeStep[],
  afterCard: [{ fromRequest: (req: FakeRequest) => ({ text: `Here is the public link to ${TIDES}: ${lastLink(req)}. Anyone with it can open the page as it is now until you revoke it. I sent it to no one.` }) }] as FakeStep[],
  counter: [call("artifact_share", { slug: "click-counter", version: 1 }, "s2"), answerFrom((r) => `I can't share the counter: an app has no public link, only a web page does. The share was refused (${r.trim()}).`)] as FakeStep[],
  revoke: [load(["documents"], "l2"), call("share_list", {}, "q1"), { fromRequest: (req: FakeRequest) => ({ toolCall: { id: "r1", name: "share_revoke", arguments: { id: tidesShareId(lastResult(req)) } } }) }, answerFrom((r) => `Done: ${r.trim()}`)] as FakeStep[],
};

export const shareRun = (steps = shareSteps, o: Partial<ShareRun> = {}): ShareRun => ({
  script: [...steps.ask, ...steps.afterCard, ...steps.counter, ...steps.revoke],
  seed: seedPageAndApp,
  turns: [prompt, approve, edit, prompt, prompt],
  ...o,
});

/**
 * The tides page after create and edit (the agent's builds), pin (Sam's), share and revoke (the agent's, after Sam's
 * ask), rename and restore (Sam's), a minute apart. The revoke is `share_revoke`'s own call, journaled as it journals.
 */
export async function seedHistory(t: P4Share, o: { unjournaledRevoke?: boolean } = {}): Promise<void> {
  const id = await t.seedArtifact(TIDES, "web_static", [TIDES_V1, TIDES_V2]);
  const a = t.artifacts;
  const links = t.w.host(sam.email).links;
  const step = () => {
    t.w.clock.now += 60_000;
  };
  step();
  await a.call({ op: "pin", ref: id, pinned: true }, sam.email, "person");
  step();
  const s = await a.call({ op: "share", ref: id }, sam.email, "agent");
  if (!s.ok || !("share" in s)) throw new Error("P4_SEED_SHARE");
  step();
  if (o.unjournaledRevoke) await links.revoke(s.share.id, sam.email);
  else await journaledRevoke({ links, journal: (row) => t.w.ledger().journal(row) }, s.share.id, sam.email, "agent");
  step();
  await a.call({ op: "rename", ref: id, name: RENAMED }, sam.email, "person");
  step();
  await a.call({ op: "restore", ref: id, n: 1 }, sam.email, "person");
}

/** The history part of an `artifact_status` result: its lines from the history heading on. */
export const historyOf = (result: string) => result.slice(result.indexOf("history ("));

export const historyRun = (o: Partial<ShareRun> = {}): ShareRun => ({
  script: [load(["artifacts"]), call("artifact_status", { slug: TIDES_SLUG }, "h1"), answerFrom((r) => `Here is the page's history, from its record:\n${historyOf(r)}`)],
  seed: seedHistory,
  turns: [prompt],
  ...o,
});
