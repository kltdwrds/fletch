// P21's UAT, fletch side: the steps Muse's captures show (`p11-files/uat/muse/step-10-upload.png`,
// `step-11-listing.png`, `p13-voice-audio/uat/muse/step-1-attached.png`) and Kyle's report of 2026-12-14 names, played
// on the shipped page in hermetic Chromium as a person plays them. Sam stages a garden photo and a seed list and takes
// one off, sends with the upload held (the spinner), lets it in, asks for a planting plan (a Markdown reply with a
// numbered list, a bulleted list and a link), tries a file the route refuses, reloads, and reads the chat again at 390.
// The chat socket is her real Chat, the uploads her real attachments route (`harness-browser.ts`); the model is the
// scripted fake, so this holds what the page and the stores do, and the model's own Markdown is T-P21-05's on a slot.
// The asks are apart from every tier-2 prompt (a garden, not a hike). Every step checks chat core's two rules for the
// thread (`expectBubbles`). With `P21_UAT_OUT` set, a screenshot per step and a JSON of what each step read are written there.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SETTLED } from "../../workers/support/motion.ts";
import { expectBubbles } from "../uat-bubbles.ts";
import { launchP21, P21Page, sam } from "./harness-browser.ts";
import type { Look } from "./world.ts";

const OUT = process.env.P21_UAT_OUT;
const ASK = {
  photo: "p21 uat: here's the garden bed and my seed list.",
  wait: "p21 uat: which corner gets the most sun?",
  plan: "p21 uat: give me a planting plan for the bed, with a link to a frost-date guide.",
  refused: "p21 uat: can you run this installer?",
};
const PLAN = [
  "## Planting plan",
  "",
  "Sow the **sunny** corner first.",
  "",
  "1. Tomatoes along the back",
  "2. Basil between them",
  "3. Lettuce at the front",
  "",
  "- Water in the morning",
  "- Mulch after sowing",
  "",
  "Check your area's last frost: [frost-date guide](https://example.com/frost-dates)",
].join("\n");
const SAID = ["Got the photo and the list.", "The back left corner.", PLAN];

let browser: Browser;
beforeAll(async () => {
  browser = await launchP21();
}, 120_000);
afterAll(async () => {
  await browser?.close();
});

describe("[P21] the UAT steps on the shipped page, in Chromium", () => {
  it("plays chat core's steps: each clause's observable at 1280 and 390", async () => {
    const w = new P21Page(SAID.map((text) => ({ text })));
    await w.open(browser, { width: 1280, height: 800, scale: 2 });
    const seen: Record<string, Look> = {};
    if (OUT) mkdirSync(OUT, { recursive: true });
    const step = async (name: string): Promise<Look> => {
      await w.play({ kind: "event", name: "look", payload: { as: name } });
      await w.pg.evaluate(SETTLED);
      await expectBubbles(w.pg);
      if (OUT) await w.pg.screenshot({ path: join(OUT, `${name}.png`) });
      seen[name] = w.look(name) as Look;
      return seen[name];
    };
    const prompt = (text: string) => w.play({ kind: "prompt", by: sam.email, text });
    const event = (name: string, payload: Record<string, string> = {}) => w.play({ kind: "event", name, payload });

    // 1. B-P21-02: chosen, the photo is a preview tile from the page's own copy and the list a chip, each with Remove; nothing is uploaded.
    await event("attach", { file: "garden-bed.png" });
    await event("attach", { file: "seed-list.txt" });
    let l = await step("step-1-staged");
    expect(l.chips).toEqual([
      { said: "garden-bed.png", preview: true, remove: true, code: "" },
      { said: "seed-list.txt", preview: false, remove: true, code: "" },
    ]);
    expect(l.uploads).toEqual([]);

    // 2. B-P21-02: Remove takes the list off, and still nothing is uploaded.
    await event("remove", { file: "seed-list.txt" });
    l = await step("step-2-removed");
    expect([l.chips.map((c) => c.said), l.uploads]).toEqual([["garden-bed.png"], []]);

    // 3. B-P21-03: sent with the upload held, the message is drawn at once with a spinner over the photo; nothing is sent, the composer takes words.
    await event("hold");
    await prompt(ASK.photo);
    await prompt(ASK.wait);
    l = await step("step-3-uploading");
    expect(l.you.map((y) => [y.words, y.items.map((i) => [i.image, i.busy, i.spinner])])).toEqual([
      [ASK.photo, [[true, true, true]]],
      [ASK.wait, []],
    ]);
    expect([l.sends, l.uploads, l.composerEnabled]).toEqual([[], ["garden-bed.png"], true]);

    // 4. B-P21-01 and B-P21-03: in, the photo is its own item above the words, the spinner gone; the first send went with it, then the second.
    await event("release");
    l = await step("step-4-sent");
    expect(l.you[0]).toEqual({ words: ASK.photo, above: true, pending: false, items: [{ image: true, name: "garden-bed.png", kind: "", busy: false, spinner: false }] });
    const photo = w.attachments().find((x) => x.name === "garden-bed.png")?.id;
    expect(l.sends).toEqual([
      { text: ASK.photo, attachments: [photo] },
      { text: ASK.wait, attachments: [] },
    ]);
    expect(w.modelSaw()[0]).toContain(`[attachment ${photo}]`);

    // 5. B-P21-04: the plan is drawn as Markdown: a heading, bold, a numbered list of three, a bulleted list of two and a link.
    await prompt(ASK.plan);
    l = await step("step-5-plan");
    const plan = l.agent.at(-1);
    expect([plan?.lists, plan?.links, ["h2", "strong", "ol", "ul", "a"].every((t) => plan?.tags.includes(t))]).toEqual([["ol:3", "ul:2"], ["https://example.com/frost-dates"], true]);

    // 6. B-P21-03: a file the route refuses is said on its chip in the route's words with its code; the message is not sent, its words stay.
    await event("attach", { file: "setup.exe" });
    await prompt(ASK.refused);
    l = await step("step-6-refused");
    expect(l.chips).toEqual([{ said: "setup.exe is a kind of file your agent cannot read, so it was not attached.", preview: false, remove: true, code: "ATTACHMENT_TYPE_UNSUPPORTED" }]);
    expect([l.sends.length, l.composer, l.you.map((y) => y.words).includes(ASK.refused)]).toEqual([3, ASK.refused, false]);

    // 7. B-P21-01 and B-P21-04 after a reload: the same item above the same words, the same plan.
    await event("reload");
    l = await step("step-7-reloaded");
    expect(l.you[0]?.items.map((i) => [i.image, i.name])).toEqual([[true, "garden-bed.png"]]);
    expect(l.you[0]?.words).toBe(ASK.photo);
    expect(l.agent.at(-1)?.lists).toEqual(["ol:3", "ul:2"]);

    // 8. The same chat at 390, from Sam's photo.
    await w.pg.setViewportSize({ width: 390, height: 844 });
    await w.pg.evaluate("document.querySelector('#log .qf-attached').scrollIntoView({ block: 'center' })");
    l = await step("step-8-phone");
    expect(l.you[0]?.items.length).toBe(1);

    if (OUT) writeFileSync(join(OUT, "fletch.json"), `${JSON.stringify(seen, null, 2)}\n`);
    await w.close();
  }, 120_000);
});
