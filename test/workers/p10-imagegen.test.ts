// P10 image generation (D-0029): `image_generate` draws one picture with FLUX.1 [schnell] on the deploy's `AI` binding,
// admitted by the Ledger on route `image` and priced there by its tiles and steps, saved as a JPEG under images/ and
// shown in the chat as an image item. Without the binding, or without the owner's own Ledger and files, it is refused
// HOST_IMAGEGEN_UNAVAILABLE and nothing runs or is counted (on a colleague's turn the chat's gate refuses the write first). The binding is a fake here; the real model is proven on a
// copy of staging.
import { describe, expect, it } from "vitest";
import { EffectBuffer } from "../../packages/agent/src/chat/tools.ts";
import type { WriteResult } from "../../packages/agent/src/files/store.ts";
import { type ImagegenDeps, imagegenNamespace } from "../../packages/agent/src/imagegen/tools.ts";
import { IMAGE_MODEL } from "../../packages/agent/src/model/routes.ts";
import { Ledger } from "../../packages/agent/src/objects/ledger.ts";
import { ObjectHarness } from "../support/object-harness.ts";
import people from "../fixtures/people.json" with { type: "json" };

const sam = people.people.find((p) => p.id === "sam-solo")!.email;
const JPEG = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, 0, 0x10));

function world(budgetMicros?: number) {
  const h = new ObjectHarness("ledger-p10-image", (ctx, e) => new Ledger(ctx as DurableObjectState, e as Env), {});
  const ledger = h.instance;
  if (budgetMicros !== undefined) h.db.exec(`INSERT INTO budgets (key, value) VALUES ('personDailyMicros', ${budgetMicros})`);
  const runs: Array<{ model: string; inputs: Record<string, unknown> }> = [];
  const ai = { run: async (model: string, inputs: Record<string, unknown>) => (runs.push({ model, inputs }), { image: JPEG }) };
  const saved: Array<{ path: string; base64?: string; mediaType: string }> = [];
  const files = { save: async (input: { path: string; base64?: string; mediaType: string }) => (saved.push(input), { ok: true, path: input.path, sha256: "x", size: 6, spilled: false, replaced: false } as WriteResult) };
  const effects = new EffectBuffer();
  const own: ImagegenDeps = { ai, wire: { ledger, tenant: "solo-sam", now: () => Date.now() }, files, effects, person: sam };
  const run = (d: ImagegenDeps, args: Record<string, unknown>) => imagegenNamespace(d).tools[0]!.execute("call-1", args as never, undefined as never, undefined as never);
  return { ledger, runs, saved, effects, own, run };
}

describe("[P10] image generation on Workers AI (D-0029)", () => {
  it("is refused HOST_IMAGEGEN_UNAVAILABLE with no AI binding or outside the owner's own turn, and nothing runs or is counted", async () => {
    const w = world();
    await expect(w.run({ ...w.own, ai: undefined }, { prompt: "a red bicycle" })).rejects.toThrow(/^HOST_IMAGEGEN_UNAVAILABLE: this deploy has no AI binding.*nothing was made or kept/);
    await expect(w.run({ ai: w.own.ai, person: sam }, { prompt: "a red bicycle" })).rejects.toThrow(/^HOST_IMAGEGEN_UNAVAILABLE: image generation runs only in the owner's own chat/);
    expect([w.runs, w.saved, await w.ledger.modelCalls()]).toEqual([[], [], []]);
  });

  it("one picture is admitted, priced by its tiles and steps, saved as a JPEG under images/ and shown as an image item", async () => {
    const w = world();
    const r = await w.run(w.own, { prompt: "a red bicycle against a white wall", name: "red-bicycle" });
    expect(w.runs).toEqual([{ model: IMAGE_MODEL, inputs: { prompt: "a red bicycle against a white wall", steps: 4 } }]);
    expect(w.saved).toHaveLength(1);
    expect(w.saved[0]).toMatchObject({ base64: JPEG, mediaType: "image/jpeg" });
    expect(w.saved[0]!.path).toMatch(/^images\/red-bicycle-[0-9a-f]{8}\.jpg$/);
    // Four 512-px tiles at $0.0000528 and four steps at $0.0001056: 633.6 micros, rounded up.
    expect((await w.ledger.modelCalls()).map((c) => [c.route, c.model, c.status, c.costMicros])).toEqual([["image", IMAGE_MODEL, "ok", 634]]);
    expect(w.effects.drain()).toEqual([{ kind: "link", id: expect.any(String), card: { id: expect.stringMatching(/^image:/), kind: "image", title: "Generated picture", text: "a red bicycle against a white wall", href: `files/${w.saved[0]!.path}` } }]);
    expect(r.content[0]).toMatchObject({ text: expect.stringContaining(`MADE: ${w.saved[0]!.path}`) });
  });

  it("a model that fails is recorded at no cost and saves nothing; one that answers with no picture is counted and saves nothing", async () => {
    const w = world();
    await expect(w.run({ ...w.own, ai: { run: async () => { throw new Error("upstream 500"); } } }, { prompt: "a fox" })).rejects.toThrow(/the image model failed and nothing was saved/);
    await expect(w.run({ ...w.own, ai: { run: async () => ({}) } }, { prompt: "a fox" })).rejects.toThrow(/returned no picture, so nothing was saved/);
    expect(w.saved).toEqual([]);
    expect(w.effects.drain()).toEqual([]);
    expect((await w.ledger.modelCalls()).map((c) => [c.status, c.costMicros])).toEqual([["failed", 0], ["ok", 634]]);
  });

  it("each picture counts against the daily cap: once it is spent the next is refused before AI.run, and the refusal costs nothing", async () => {
    const w = world(600);
    await w.run(w.own, { prompt: "a lighthouse" });
    await expect(w.run(w.own, { prompt: "a second lighthouse" })).rejects.toThrow(/^BUDGET_PERSON_EXHAUSTED: no picture was made/);
    expect(w.runs).toHaveLength(1);
    expect(w.saved).toHaveLength(1);
    expect((await w.ledger.modelCalls()).map((c) => [c.status, c.code, c.costMicros])).toEqual([["ok", null, 634], ["refused", "BUDGET_PERSON_EXHAUSTED", 0]]);
  });
});
