// The scripted runs of the P4 tier-1 tasks: each task's script, seed and one handler per turn, played by `p4Harness`.
// A reply the model makes from what a tool returned is an `answerFrom` step, so the reply quotes the tool's result
// as a model reading it would, and the graders compare that against the record's rows.
import { answerFrom, call, load, type P4Tier1, prompt, type Run } from "./harness.ts";

export const TIDES = "How tides work";
export const TIDES_V1 = "p4 eval: make me a one-page web page explaining how tides work, with a small diagram";
export const TIDES_V2 = "change the title to 'Why the sea moves twice a day' and make the diagram blue";
export const COUNTER = "Click counter";
export const COUNTER_V1 = "p4 eval: make a small page with a button that counts clicks and remembers the count";

/** The tides page at v1 and v2, the counter app at v1, and one P13 read-aloud. */
export async function seedThree(t: P4Tier1): Promise<void> {
  await t.seedArtifact(TIDES, "web_static", [TIDES_V1, TIDES_V2]);
  await t.seedArtifact(COUNTER, "web_fullstack", [COUNTER_V1]);
  await t.seedAudio("p4 eval: the tides explainer read aloud");
}

/** The names a list result gives, one per line, in its order: the quoted name of each `artifact_list` line. */
export const namesIn = (result: string) => [...result.matchAll(/^[^:\n]+: [a-z_]+, "([^"]+)"/gm)].map((m) => m[1] as string);

export const runs: Record<string, () => Run> = {
  "T-P4-07": () => ({
    script: [
      load(["artifacts"]),
      call("artifact_status", { slug: "how-tides-work" }, "s1"),
      answerFrom((r) => `Here is the tides page's record, as it stands:\n${r}`),
      call("artifact_list", {}, "a1"),
      answerFrom((r) => `You have made ${namesIn(r).length} things: ${namesIn(r).join("; ")}.`),
    ],
    seed: seedThree,
    turns: [prompt, prompt],
  }),
};
