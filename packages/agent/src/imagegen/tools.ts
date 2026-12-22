// Image generation (D-0029): `image_generate` draws one picture with FLUX.1 [schnell] on Workers AI over the deploy's
// `AI` binding and saves it as one JPEG in the person's files under images/, shown in the chat as an `image` item. Each
// picture is admitted by the Ledger on route `image` before `AI.run` and written there as a `model_calls` row priced
// by its tiles and steps (`IMAGE_PRICES`), as speech is (F71): no picture is drawn outside that admission. A deploy
// with no `AI` binding, and any turn that is not the owner's own (no Ledger wired, no files to save to), is refused
// `HOST_IMAGEGEN_UNAVAILABLE` with its reason (D-0001); nothing is drawn as a stand-in.
import { Type } from "@earendil-works/pi-ai";
import { unavailable } from "@qyvr/host";
import type { EffectBuffer } from "../chat/tools.ts";
import type { LedgerSink, ModelCallRow } from "../ledger/types.ts";
import { IMAGE_MODEL } from "../model/routes.ts";
import { logCaughtFault } from "../obs/fault.ts";
import type { DocumentsApi } from "../render/tools.ts";
import type { Namespace, ToolSpec } from "../tools/registry.ts";

/** FLUX.1 [schnell]'s default and its picture: 4 steps, 1024 by 1024, which Workers AI prices as four 512-px tiles. */
export const IMAGE_STEPS = 4;
export const IMAGE_TILES = 4;
export const IMAGE_FAILED = "IMAGE_FAILED";
const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;

type AiRun = { run(model: string, inputs: Record<string, unknown>): Promise<unknown> };
/** What admits and records each picture: the tenant's Ledger, the tenant and the clock (the speech wire's shape). */
export interface ImageWire {
  ledger: LedgerSink;
  tenant: string;
  now(): number;
}
/** The owner's own turn: the binding, the Ledger, their files and the chat's effects. Absent parts are the refusal. */
export interface ImagegenDeps {
  ai?: unknown;
  wire?: ImageWire;
  files?: Pick<DocumentsApi, "save">;
  effects?: EffectBuffer;
  person: string;
}

const Params = Type.Object({
  prompt: Type.String({ minLength: 1, maxLength: 2048, description: "What the picture shows, in detail: subject, setting, style, light and colours." }),
  name: Type.Optional(Type.String({ minLength: 1, maxLength: 40, description: "A short file name in lower-case words joined by dashes, such as red-bicycle." })),
});

/** Why this turn cannot generate images, in the person's words. */
export function imagegenOffReason(d: ImagegenDeps): string | null {
  if (!d.ai) return "this deploy has no AI binding, so it cannot generate images";
  if (!d.wire?.ledger.admit || !d.files || !d.effects) return "image generation runs only in the owner's own chat, where the Ledger counts each picture";
  return null;
}

export function imagegenNamespace(d: ImagegenDeps): Namespace {
  const generate: ToolSpec<typeof Params> = {
    name: "image_generate",
    kind: "observation",
    mutates: true,
    label: "Generate a picture",
    description:
      "Draw one picture from a description (FLUX.1 schnell on Workers AI, about $0.0006 a picture, counted in the Ledger) and save it in the person's files under images/; the chat shows it. Only when the person asks for a picture. Refused HOST_IMAGEGEN_UNAVAILABLE where this deploy cannot generate images; then say so with the code and that nothing was made or kept.",
    parameters: Params,
    execute: async (_id, p) => {
      const off = imagegenOffReason(d);
      if (off) {
        const r = unavailable("imagegen", `${off}; nothing was made or kept`);
        throw new Error(`${r.code}: ${r.reason}`);
      }
      const ai = d.ai as AiRun, wire = d.wire as ImageWire, files = d.files as Pick<DocumentsApi, "save">, effects = d.effects as EffectBuffer;
      const id = crypto.randomUUID().slice(0, 8);
      const stem = p.name && NAME.test(p.name) ? p.name : "picture";
      const path = `images/${stem}-${id}.jpg`;
      const runId = `image:${id}`;
      const row = (status: ModelCallRow["status"], code: string | null, startedAt: number | null): ModelCallRow => ({
        tenant: wire.tenant, person: d.person, runId, route: "image", model: IMAGE_MODEL, attempt: 1, status, code, httpStatus: null,
        inputTokens: 0, outputTokens: 0, reasoningTokens: 0, cachedTokens: 0, units: { tiles: IMAGE_TILES, steps: IMAGE_STEPS }, at: wire.now(),
        startedAt, firstTokenAt: null, finishedAt: startedAt === null ? null : wire.now(),
      });
      const record = (r: ModelCallRow) => wire.ledger.record(r).then(() => true, (e: unknown) => { logCaughtFault("imagegen.ledger_record", "LEDGER_UNAVAILABLE", e); return false; });
      const admitted = await (wire.ledger.admit as NonNullable<LedgerSink["admit"]>)({ person: d.person, runId, model: IMAGE_MODEL, route: "image" }).catch((e: unknown) => {
        logCaughtFault("imagegen.admit", "BUDGET_UNAVAILABLE", e);
        return { ok: false as const, code: "BUDGET_UNAVAILABLE" as const, reason: String(e) };
      });
      if (!admitted.ok) {
        await record(row("refused", admitted.code, null));
        throw new Error(`${admitted.code}: no picture was made: ${admitted.reason}`);
      }
      const started = wire.now();
      let out: unknown;
      try {
        out = await ai.run(IMAGE_MODEL, { prompt: p.prompt, steps: IMAGE_STEPS });
      } catch (e) {
        await record(row("failed", IMAGE_FAILED, started));
        throw new Error(`${IMAGE_FAILED}: the image model failed and nothing was saved: ${String((e as Error)?.message ?? e).slice(0, 160)}`);
      }
      // The call ran, so it is counted whatever it returned.
      if (!(await record(row("ok", null, started)))) throw new Error("LEDGER_UNAVAILABLE: the picture's Ledger row was not written, so it is not used");
      const base64 = (out as { image?: unknown } | null)?.image;
      if (typeof base64 !== "string" || !base64) throw new Error(`${IMAGE_FAILED}: the image model returned no picture, so nothing was saved`);
      const saved = await files.save({ path, base64, mediaType: "image/jpeg" }, d.person);
      if (!saved.ok) throw new Error(`${saved.code}: the picture was made but not saved: ${saved.reason}`);
      effects.push({ kind: "link", id: `${id}:image`, card: { id: `image:${id}`, kind: "image", title: "Generated picture", text: p.prompt.slice(0, 200), href: `files/${path}` } });
      return {
        content: [{ type: "text" as const, text: `MADE: ${path} (JPEG, ${saved.size} bytes) is in the person's files; the chat shows the picture itself. Say it is ready and that it was generated.` }],
        details: { path, model: IMAGE_MODEL, bytes: saved.size },
      };
    },
  };
  return { name: "images", description: "generate a picture from a description and save it in the person's files", deferral: "names", tools: [generate] as ToolSpec[] };
}
