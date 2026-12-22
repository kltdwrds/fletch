// Model routes (open-decisions.md D1, D-0048): each route's own model is on Workers AI, reached over the `AI`
// binding with no key, and the base config's vars move chat to Muse Ember (below). DeepSeek V4.1 Flash carries every
// route that writes or summarises (the builder and sub-agents, jobs, compaction, captions, and chat when it stays on
// Cloudflare); Gemma 4 26B gives the verifier's short verdicts under a tight ceiling. GLM 5.3 Flash, every route's
// model until Cloudflare retired it on 2026-11-20 (HTTP 410), is gone from every route.
//
// How a deploy reaches models is its own configuration (`modelConfig`, D-0044), never a hardcoded gateway: the
// agent's base config (packages/agent/wrangler.jsonc) sets both vars, so a deploy that keeps them runs chat on Muse
// Ember. With neither var, every route goes to Workers AI over the binding with no gateway option at all. Setting
// the `AI_GATEWAY_ID` var routes every call through that AI Gateway, and `CHAT_PROVIDER = "meta"` with it moves the
// chat route to Muse Ember 1.1 on Meta's own Model API, reached as the gateway's custom provider `meta`
// with the key stored on the gateway. There is no fallback model: an Ember failure is the turn's, by name. Vars that
// name something this deploy cannot reach fail every model call with `MODEL_CONFIG_INVALID`, never a quiet call to
// Workers AI instead.
import type { Model } from "@earendil-works/pi-ai";

/**
 * DeepSeek V4.1 Flash on Workers AI (its catalog entry, read 2026-12-14: 1,048,576-token window, tool calling, vision,
 * reasoning effort none to max, default high): the model of every route that writes or summarises, and chat's when
 * `CHAT_PROVIDER=workers-ai`. Its window matches Muse Ember's, so compaction can summarise any chat Ember holds.
 */
export const DEEPSEEK_FLASH = "@cf/deepseek-ai/deepseek-v4.1-flash-1214";
/**
 * Gemma 4 26B A4B on Workers AI (its catalog entry, read 2026-12-14: 256,000-token window, tool calling, vision): the
 * verifier's model, a third of DeepSeek's price for a one-line verdict. It refuses an image under 10 px a side (HTTP
 * 400, tried 2026-12-14), so captions stay on DeepSeek.
 */
export const GEMMA = "@cf/google/gemma-4-26b-a4b-it";
/**
 * Muse Ember 1.1 on Meta's Model API (dev.meta.ai/docs/muse-ember, read 2026-12-14): Meta's efficient model in the
 * Muse family, Standard mode only, so Meta does not train on what is sent. The chat route's default (the base
 * config's vars), chosen on Kyle's ruling of 2026-12-14 because Meta removes Muse Spark 1.3 Contributor on
 * 2026-12-16 and offers no other Contributor model (D-0044). A deploy that must keep chat content on Cloudflare sets
 * `CHAT_PROVIDER=workers-ai`. Meta redacted the reasoning text for API keys on Muse Spark, so a turn on Meta may
 * show no thinking.
 */
export const MUSE_EMBER = "muse-ember-1.1";

/** Where the chat route runs: Workers AI over the binding, or Meta through the gateway's stored key. */
export type ChatProvider = "workers-ai" | "meta";

/** How this deploy reaches models, read from its vars by `modelConfig`. */
export interface ModelConfig {
  /** The AI Gateway every call goes through; null sends no gateway option. */
  gatewayId: string | null;
  /** The chat route's provider; `workers-ai` whenever `fault` is set, so nothing else branches on a bad config. */
  chatProvider: ChatProvider;
  /** Vars this deploy cannot serve: every model call fails with this before any network (D-0001, D-0044). */
  fault?: ModelConfigFault;
}
/**
 * Why a deploy's model vars cannot be served, and what they asked the chat route for: `provider` is the
 * `CHAT_PROVIDER` value, `model` the model it names (`unknown` for a provider this file does not know). A
 * refused chat row names these, never the Workers AI model the deploy did not ask for.
 */
export interface ModelConfigFault {
  code: "MODEL_CONFIG_INVALID";
  reason: string;
  provider: string;
  model: string;
}
/** The models when neither var is set: Workers AI over the binding, no gateway, no key. */
export const NO_VARS_MODELS: ModelConfig = Object.freeze({ gatewayId: null, chatProvider: "workers-ai" });

/** The vars `modelConfig` reads; both optional, and a deploy that sets neither gets `NO_VARS_MODELS`. */
export interface ModelVars {
  AI_GATEWAY_ID?: string;
  CHAT_PROVIDER?: string;
}
/**
 * A deploy's model configuration from its vars; it never throws, since a Durable Object constructor that
 * throws is a 500 to the owner. `meta` is reached only through a gateway (its key is stored there, never in
 * the Worker), so `CHAT_PROVIDER=meta` without `AI_GATEWAY_ID`, or a provider this file does not know, is a
 * fault that names the var.
 */
export function modelConfig(env: ModelVars): ModelConfig {
  const gatewayId = env.AI_GATEWAY_ID?.trim() || null;
  const named = env.CHAT_PROVIDER?.trim().toLowerCase() ?? "";
  if (named === "" || named === "workers-ai") return { gatewayId, chatProvider: "workers-ai" };
  const asked = named.slice(0, 40);
  const fault = (reason: string, model: string): ModelConfig => ({ gatewayId, chatProvider: "workers-ai", fault: { code: "MODEL_CONFIG_INVALID", reason, provider: asked, model } });
  if (named !== "meta") return fault(`CHAT_PROVIDER is "${asked}"; it takes workers-ai or meta`, "unknown");
  if (!gatewayId) return fault("CHAT_PROVIDER=meta is reached only through an AI Gateway, and AI_GATEWAY_ID is not set", MUSE_EMBER);
  return { gatewayId, chatProvider: "meta" };
}

/** Each route's own model, on Workers AI; `routeModel` applies a deploy's configuration. */
export const ROUTES = {
  chat: DEEPSEEK_FLASH,
  compaction: DEEPSEEK_FLASH,
  job: DEEPSEEK_FLASH,
  subagent: DEEPSEEK_FLASH,
  verifier: GEMMA,
  /** The caption step (M24.3): words for an image the asking route's model cannot be shown. */
  caption: DEEPSEEK_FLASH,
} as const;
/** A generation route; `Route` adds the embedding route, which has no chat model and no tier. */
export type ChatRoute = keyof typeof ROUTES;
export type Route = ChatRoute | "embedding" | "speech" | "image";

/** The speech models (F71, D-0026): Workers AI's whisper-large-v3-turbo transcribes, aura-2-en speaks. */
export const TRANSCRIBE_MODEL = "@cf/openai/whisper-large-v3-turbo";
export const SPEAK_MODEL = "@cf/deepgram/aura-2-en";
export const SPEECH_MODELS = [TRANSCRIBE_MODEL, SPEAK_MODEL] as const;
/** Image generation (D-0029): FLUX.1 [schnell] on Workers AI, a 1024-px JPEG in four steps; route `image`. */
export const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";

/** The model `route` calls under `config`: Muse Ember for chat on Meta, else the route's own. */
export function routeModel(route: ChatRoute, config: ModelConfig = NO_VARS_MODELS): string {
  return route === "chat" && config.chatProvider === "meta" ? MUSE_EMBER : ROUTES[route];
}

/**
 * Embeddings for semantic memory search (D1, M12.2): bge-base on Workers AI into Vectorize, with `cls`
 * pooling for index and query alike (the model's own advice; the two poolings do not compare).
 */
export const EMBEDDING_MODEL = "@cf/baai/bge-base-en-v1.5";
export const EMBEDDING_DIMENSIONS = 768;
export const EMBEDDING_POOLING = "cls";

/** The provider that serves a model: Meta for Muse Ember, reached through the configured gateway; Workers AI for any other id. */
export const providerOf = (model: string): ChatProvider => (model === MUSE_EMBER ? "meta" : "workers-ai");
/** pi's provider name for a model's host, as its messages carry it. */
export const piProvider = (model: string): string => (providerOf(model) === "workers-ai" ? "cloudflare-workers-ai" : providerOf(model));

/**
 * Model tiers a company policy picks from (M10.2): the models its members' agents may call. The
 * Ledger refuses a call to a model outside the tier before it is made. `standard` is every model a
 * route or the chat provider names today, so the default changes nothing; `economy` is the Workers AI models every
 * route names, so it refuses only chat on Meta and every feature still runs. The two speech models (F71) and the image
 * model (D-0029) are in both: a tier picks the text models.
 */
export const MODEL_TIERS = {
  economy: [...new Set<string>([...Object.values(ROUTES), ...SPEECH_MODELS, IMAGE_MODEL])],
  standard: [...new Set<string>([...Object.values(ROUTES), MUSE_EMBER, ...SPEECH_MODELS, IMAGE_MODEL])],
} as const satisfies Record<string, readonly string[]>;
export type ModelTier = keyof typeof MODEL_TIERS;
export const DEFAULT_TIER: ModelTier = "standard";
export const isModelTier = (t: unknown): t is ModelTier => typeof t === "string" && Object.hasOwn(MODEL_TIERS, t);

/** pi's API name for this adapter: OpenAI chat completions carried by the `AI` binding, to Workers AI or through a gateway. */
export const BINDING_API = "workers-ai-binding";

/**
 * DeepSeek V4.1 Flash's and Gemma 4's windows are their Workers AI catalog entries' (read 2026-12-14); Muse Ember 1.1's
 * is Meta's model page (dev.meta.ai/docs/muse-ember, read 2026-12-14); others take a conservative default.
 */
const CONTEXT_WINDOW: Record<string, number> = { [DEEPSEEK_FLASH]: 1_048_576, [GEMMA]: 256_000, [MUSE_EMBER]: 1_048_576 };
/**
 * Reasoning effort per route (M18.3), sent as `reasoning_effort` to Workers AI and to Meta alike. DeepSeek V4.1
 * Flash takes `none`, `low`, `high` or `max` and defaults to `high` (its catalog entry, read 2026-12-14); Muse Ember
 * 1.1 takes `minimal` to `max` and defaults to `max` (dev.meta.ai/docs/muse-ember, read 2026-12-14), so the chat
 * route's `high` is on both. Chat reasons at `high` on Kyle's word (log, 2026-12-21): at `low` Ember answered fast but
 * shallow. A route absent here sends none and keeps the model's default until its cost is measured.
 */
export type ReasoningEffort = "low" | "high" | "max";
export const REASONING_EFFORT: Partial<Record<Route, ReasoningEffort>> = { chat: "high" };
/**
 * Time bounds per route (M19.1, QYVR-169), beside the effort they were measured at: a call with no first
 * token (reasoning, text or a tool call) within `firstTokenMs` is aborted with `MODEL_FIRST_TOKEN_TIMEOUT`,
 * and one not finished within `totalMs` with `MODEL_CALL_TIMEOUT`. A route named here also retries a
 * 408, a 5xx or a first-token timeout once, as its own Ledger row. `totalMs` bounds the whole call, every
 * retry and Retry-After wait inside it (D-0044), so a turn ends inside it however many attempts it makes.
 * Muse Ember streams no reasoning, so its first token waits for the whole of it. At `high` on fletch's own chat prefix
 * (2026-12-21, 48 calls): first tokens at 0.8 s to 17.2 s, the longest after 5,606 reasoning tokens, at 260 to 330
 * tokens a second; so reasoning up to the 16,384-token output ceiling can take about 63 s before a first token, and
 * `firstTokenMs` is 80 s. Two first-token windows stay inside `totalMs`, so a retry after one still times out as a
 * first token. A route absent here waits as long as Workers AI does until it is measured.
 */
export interface CallBounds {
  firstTokenMs: number;
  totalMs: number;
}
export const CALL_BOUNDS: Partial<Record<Route, CallBounds>> = { chat: { firstTokenMs: 80_000, totalMs: 180_000 } };
/** Output ceilings per route where the default is too generous: a verdict is a few lines, a caption a paragraph. */
const MAX_TOKENS: Partial<Record<Route, number>> = { verifier: 2_048, caption: 1_024 };

/**
 * What each model takes as input (M24.3): DeepSeek V4.1 Flash and Gemma 4 take images by their Workers AI catalog
 * entries (`vision`, read 2026-12-14, and each captioned an image that day; Gemma refuses one under 10 px a side);
 * Muse Ember 1.1 takes image input, with the same
 * request body as Muse Spark's `image_url` parts (dev.meta.ai/docs/muse-ember, read 2026-12-14). A model absent
 * here takes text alone, so an image never reaches one unasked.
 */
const MODEL_INPUT: Record<string, ReadonlyArray<"text" | "image">> = {
  [DEEPSEEK_FLASH]: ["text", "image"],
  [GEMMA]: ["text", "image"],
  [MUSE_EMBER]: ["text", "image"],
};
const inputOf = (model: string): Array<"text" | "image"> => [...(MODEL_INPUT[model] ?? ["text"])];
/** Whether a route's model takes image input under `config`: an image goes to the model only then. */
export const acceptsImages = (route: ChatRoute, config: ModelConfig = NO_VARS_MODELS): boolean => inputOf(routeModel(route, config)).includes("image");

export function modelFor(route: ChatRoute, config: ModelConfig = NO_VARS_MODELS): Model<typeof BINDING_API> {
  const id = routeModel(route, config);
  return {
    id,
    name: id,
    api: BINDING_API,
    provider: piProvider(id),
    baseUrl: providerOf(id) === "workers-ai" ? "binding:AI" : `binding:AI/gateway/${providerOf(id)}`,
    input: inputOf(id),
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    reasoning: true,
    contextWindow: CONTEXT_WINDOW[id] ?? 131_072,
    maxTokens: MAX_TOKENS[route] ?? 16_384,
  };
}
