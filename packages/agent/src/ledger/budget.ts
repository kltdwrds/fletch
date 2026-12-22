// Budget decisions and prices (AD-11, M5.1). Pure: the Ledger object passes the sums it read, so the
// order of the checks and their codes are tested without storage.
import { DEFAULT_TIER, MODEL_TIERS, type ModelTier } from "../model/routes.ts";
import type { Admission, AdmitResult } from "./types.ts";

/** Daily caps in millionths of a US dollar (M28.1); an admin sets them through the Company's policies. */
export interface Budgets {
  tenantDailyMicros: number;
  personDailyMicros: number;
  /** The tenant's speech spend in a UTC calendar month (P13, D-0026): route `speech` alone counts against it. */
  tenantSpeechMonthlyMicros: number;
}
export const BUDGET_KEYS = ["tenantDailyMicros", "personDailyMicros", "tenantSpeechMonthlyMicros"] as const satisfies ReadonlyArray<keyof Budgets>;
export const isBudgetKey = (k: string): k is keyof Budgets => (BUDGET_KEYS as readonly string[]).includes(k);

/** The product's defaults: $2 a person and $20 a company a day (DECISIONS-LOG, M28.1), and $5 of speech a month (F71, D-0026). */
export const DEFAULT_BUDGETS: Budgets = { tenantDailyMicros: 20_000_000, personDailyMicros: 2_000_000, tenantSpeechMonthlyMicros: 5_000_000 };

/** Dollars from micros for a reason or a page: whole cents as cents, anything finer to the micro-dollar. */
export function dollars(micros: number): string {
  const d = micros / 1_000_000;
  return `$${micros % 10_000 === 0 ? d.toFixed(2) : d.toFixed(6).replace(/0+$/, "")}`;
}

/**
 * Unit prices in US dollars per million tokens, from each model's page (DeepSeek V4.1 Flash and Gemma 4 from their
 * Workers AI catalog entries, read 2026-12-14: $0.30 input, $1.20 output, $0.006 cached input, and $0.10 input, $0.30
 * output, $0.05 cached input; bge-base-en-v1.5 from the Workers AI
 * pricing page 2026-10-13: $0.067 input, embeddings have no output; Muse Ember 1.1 from Meta's
 * price page, dev.meta.ai/products/meta-model-api read 2026-12-14: $0.07 input, $0.35 output, $0.002 cached
 * input). A model without a listed price is costed at zero here and says so through `priced: false`; the
 * Ledger then charges `chargeMicros` instead (M28.1). A row is priced by `pricedModel`.
 */
export const PRICES: Record<string, { input: number; output: number; cached: number }> = {
  "@cf/deepseek-ai/deepseek-v4.1-flash-1214": { input: 0.3, output: 1.2, cached: 0.006 },
  "@cf/google/gemma-4-26b-a4b-it": { input: 0.1, output: 0.3, cached: 0.05 },
  "muse-ember-1.1": { input: 0.07, output: 0.35, cached: 0.002 },
  "@cf/baai/bge-base-en-v1.5": { input: 0.067, output: 0, cached: 0.067 },
};

/** Cost in millionths of a dollar: uncached input, cached input and output at their own prices. */
export function costMicros(model: string, tokens: { input: number; output: number; cached: number }): { micros: number; priced: boolean } {
  const p = PRICES[model];
  if (!p) return { micros: 0, priced: false };
  const uncached = Math.max(0, tokens.input - tokens.cached);
  return { micros: Math.round(uncached * p.input + tokens.cached * p.cached + tokens.output * p.output), priced: true };
}

/**
 * What an unpriced call is charged against the dollar caps (M28.1): a frontier-class price, so a model
 * the table lacks can only over-count, never pass as free.
 */
export const UNPRICED_FALLBACK = { input: 3, output: 15, cached: 0.3 };

/** The cost a call is charged: its price, else the fallback. */
export function chargeMicros(model: string, tokens: { input: number; output: number; cached: number }): number {
  const priced = costMicros(model, tokens);
  if (priced.priced) return priced.micros;
  const p = UNPRICED_FALLBACK;
  const uncached = Math.max(0, tokens.input - tokens.cached);
  return Math.round(uncached * p.input + tokens.cached * p.cached + tokens.output * p.output);
}

/**
 * Speech prices (F71, D-0026), from the Workers AI pricing page (2026-11-08): whisper-large-v3-turbo $0.0005 per audio
 * minute in, aura-2-en $0.030 per 1,000 characters out. A speech call is priced by its units, not its tokens.
 */
export const SPEECH_PRICES: Record<string, { perMinute?: number; perThousandChars?: number }> = {
  "@cf/openai/whisper-large-v3-turbo": { perMinute: 0.0005 },
  "@cf/deepgram/aura-2-en": { perThousandChars: 0.03 },
};

/** What one speech call costs in micros: its audio minutes or its characters at the model's price; at least one micro when priced. */
export function speechMicros(model: string, units: { ms?: number; chars?: number }): { micros: number; priced: boolean } {
  const p = SPEECH_PRICES[model];
  if (!p) return { micros: 0, priced: false };
  const dollars = (p.perMinute ?? 0) * ((units.ms ?? 0) / 60_000) + (p.perThousandChars ?? 0) * ((units.chars ?? 0) / 1000);
  return { micros: Math.max(1, Math.ceil(dollars * 1_000_000)), priced: true };
}

/**
 * Image prices (D-0029), from the Workers AI pricing page (2026-12-21): FLUX.1 [schnell] $0.0000528 per 512-px tile and
 * $0.0001056 per step, so a 1024-px picture in four steps is about $0.00063.
 */
export const IMAGE_PRICES: Record<string, { perTile: number; perStep: number }> = {
  "@cf/black-forest-labs/flux-1-schnell": { perTile: 0.0000528, perStep: 0.0001056 },
};

/** What one picture costs in micros: its tiles and steps at the model's price; at least one micro when priced. */
export function imageMicros(model: string, units: { tiles?: number; steps?: number }): { micros: number; priced: boolean } {
  const p = IMAGE_PRICES[model];
  if (!p) return { micros: 0, priced: false };
  return { micros: Math.max(1, Math.ceil((p.perTile * (units.tiles ?? 0) + p.perStep * (units.steps ?? 0)) * 1_000_000)), priced: true };
}

export const isPriced = (model: string): boolean => Object.hasOwn(PRICES, model) || Object.hasOwn(SPEECH_PRICES, model) || Object.hasOwn(IMAGE_PRICES, model);
/**
 * The model a Ledger row is priced by (D-0044): the one that answered when the table lists it, else the one
 * asked for, so a provider that names its answer by a dated id is charged its own price, not the fallback.
 */
export const pricedModel = (served: string, asked?: string): string => (isPriced(served) || asked === undefined ? served : asked);

/** The run's tokens (its ceiling stays in tokens), and the person's and the tenant's day in micros. */
export interface Spent {
  run: number;
  personMicros: number;
  tenantMicros: number;
}

/** What the Company's policies hand the Ledger to enforce before every call (M10.2). */
export interface CompanyPolicy {
  /** Only the caps an admin set (M28.1); the Ledger's environment default covers the rest. */
  budgets: Partial<Budgets>;
  modelTier: ModelTier;
  /** Members whose agent an admin disabled: no call of theirs is admitted. */
  disabled: string[];
}

export const DEFAULT_POLICY: Omit<CompanyPolicy, "budgets"> = { modelTier: DEFAULT_TIER, disabled: [] };

/** A disabled agent first, then the model tier, then a model with no price (M28.1); budgets follow in `decide`. */
export function admitPolicy(policy: Pick<CompanyPolicy, "modelTier" | "disabled">, a: Admission): AdmitResult {
  if (policy.disabled.includes(a.person)) return { ok: false, code: "AGENT_DISABLED", reason: "an admin has disabled this agent" };
  const allowed: readonly string[] = MODEL_TIERS[policy.modelTier];
  if (a.model !== undefined && !allowed.includes(a.model)) return { ok: false, code: "MODEL_TIER_REFUSED", reason: `${a.model} is outside the company's ${policy.modelTier} tier` };
  if (a.model !== undefined && !isPriced(a.model)) return { ok: false, code: "MODEL_UNPRICED", reason: `${a.model} has no price, so its spend cannot be counted against the daily caps` };
  return { ok: true };
}

/** The run's ceiling first, then the person's day, then the tenant's day. */
export function decide(spent: Spent, budgets: Budgets, ceiling: number | undefined): AdmitResult {
  if (ceiling !== undefined && spent.run >= ceiling) return { ok: false, code: "RUN_CEILING_REACHED", reason: `the run has used ${spent.run} of its ${ceiling} tokens` };
  if (spent.personMicros >= budgets.personDailyMicros) return { ok: false, code: "BUDGET_PERSON_EXHAUSTED", reason: `this person has spent ${dollars(spent.personMicros)} of ${dollars(budgets.personDailyMicros)} today` };
  if (spent.tenantMicros >= budgets.tenantDailyMicros) return { ok: false, code: "BUDGET_TENANT_EXHAUSTED", reason: `the tenant has spent ${dollars(spent.tenantMicros)} of ${dollars(budgets.tenantDailyMicros)} today` };
  return { ok: true };
}

/** The speech cap (F71, D-0026): the month's speech spend against the tenant's monthly cap, before any `AI.run`. */
export function decideSpeech(monthMicros: number, budgets: Pick<Budgets, "tenantSpeechMonthlyMicros">): AdmitResult {
  if (monthMicros >= budgets.tenantSpeechMonthlyMicros) return { ok: false, code: "SPEECH_BUDGET_EXHAUSTED", reason: `this deploy has spent ${dollars(monthMicros)} of its ${dollars(budgets.tenantSpeechMonthlyMicros)} speech budget this month` };
  return { ok: true };
}

/** The first moment of the UTC calendar month a timestamp falls in, as the speech cap counts it. */
export function monthStart(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

/** The UTC day a timestamp falls in, as budgets count it. */
export function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function dayStart(ms: number): number {
  return Date.parse(`${utcDay(ms)}T00:00:00.000Z`);
}
