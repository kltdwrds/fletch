---
id: D-0044
title: The agent reaches models two ways, Workers AI and Meta through an AI Gateway, with chat on Meta's Muse Ember 1.1 and no fallback model; invalid model vars fail every call by name
status: accepted
supersedes: D-0020
door: two-way
decided: 2026-12-14
decider: orchestrator
kyle: money
confirmation: test/workers/f1-models.test.ts
revisit-when: Meta offers a Contributor model again, Ember fails turns that Muse Spark passed (a tier-2 must-have below 3 of 3 on Ember that was 3 of 3 on Spark), the chat route's daily spend passes the default budgets in normal use, or an owner needs a third provider
---
Ruling: `packages/agent/src/model/` reaches Workers AI over the `AI` binding (through `AI_GATEWAY_ID` when set) and,
for the chat route only under `CHAT_PROVIDER=meta` with a gateway, `muse-ember-1.1` through the gateway's custom
provider `meta`, priced in the Ledger at Meta's $0.07 input, $0.002 cached input and $0.35 output a million tokens;
nothing else, and no call is re-sent to another model. This replaces D-0020, whose chat model was
`muse-spark-1.3-contributor`, because Meta removes the Muse Spark 1.2 and 1.3 Contributor models from its Model API
on 2026-12-16 at 08:00 PT, after which every chat on the base config (staging's included) and every real-model slot
run would fail, and Kyle ruled on 2026-12-14: "Move to another contributor if available otherwise something cheap
but useable". Meta lists no other Contributor model, so the orchestrator took Ember, the cheapest Meta model with
the same request body, a 1M window, tool calling and image input. If wrong, the base config names another model
here, or sets `CHAT_PROVIDER=workers-ai` (DeepSeek V4.1 Flash since D-0048) and chat leaves Meta.

## Rulings carried from D-0020

D-0020 (2026-10-30) set these when Kyle chose "just Workers AI and gateway" for a standalone fletch; they stand
unchanged, so each eval answer stays attributable to one model.

- **No fallback model.** An Ember failure is the turn's, by its code; it is not re-sent to Workers AI. The path keeps its
  429 Retry-After loop (at most 3 retries, 60 s cap) and one transient retry, and the chat route's
  `CALL_BOUNDS.chat.totalMs` (180 s) bounds the whole call, waits and retries included.
- **Misconfiguration is a per-call refusal, not a constructor throw.** `modelConfig` never throws;
  `CHAT_PROVIDER=meta` without `AI_GATEWAY_ID`, or any value but `workers-ai` and `meta`, sets a fault, and every
  model call, embeddings included, fails with `MODEL_CONFIG_INVALID` and a reason naming the var, before any
  network and recorded as `refused`. A refused chat row names the provider and model the vars asked for, never the
  Workers AI model the faulted config falls back to.
- **One request builder.** The two bodies differ only in `model` and `stream_options: { include_usage: true }`,
  both added for Meta alone.
- **Pricing.** A Ledger row is priced by the model that answered when `PRICES` lists it, else by the model asked
  for, so a provider's dated id is charged its own price, never the unpriced fallback. The `provider` column holds
  `workers-ai` or `meta`.
- **Meta is the default.** The base config sets `AI_GATEWAY_ID=qyvr` and `CHAT_PROVIDER=meta`, so Meta sees each
  chat's content; Ember runs in Standard mode, which Meta does not train on. A deploy that must keep chat content on
  Cloudflare sets `CHAT_PROVIDER=workers-ai` (DeepSeek V4.1 Flash since D-0048; GLM 5.3 Flash, retired 2026-11-20,
  before).

## Context

- **The removal** is Meta's notice to Kyle, relayed 2026-12-12: the Contributor models leave the Model API on
  2026-12-16 at 08:00 PT, and calls to `muse-spark-1.3-contributor` fail after that. No public Meta page named the
  date when this record was written.
- **The model** (dev.meta.ai/docs/muse-ember and /docs/choose-a-model, read 2026-12-14): Muse Ember is "the efficient
  execution model in the Muse family". It takes text and image input, has a 1,048,576-token window, takes reasoning
  effort `minimal` to `max` (default `max`; the chat route sends `high`, log 2026-12-21), accepts the same request body as Muse Spark
  and runs in Standard mode only. Meta recommends Spark for "a lower-cost main loop for agents and assistants" and
  Ember for tool calls, tight tool loops and sub-agent tasks, so whether Ember carries fletch's main loop is
  measured, not assumed: the first chat turns on staging and the next slot runs say.
- **Prices** (dev.meta.ai/products/meta-model-api, read 2026-12-14): from D-0024's slot measurement on Spark
  (17,448 input tokens, 96.6% cached) and 500 output tokens, one call costs about $0.00025 on Ember, against $0.00019
  on Contributor and $0.0054 on Spark in Standard mode. Ember's own cache share is unmeasured until its first slot
  run; with nothing cached the same call costs about $0.0014. The default budgets ($2 a person and $20 a company a
  day) are unchanged.
- **Evidence:** every tier-2 run since 2026-10-31 (e67f694, when Muse Spark became the default) was played on
  Spark's Contributor variant. From this record on, a slot run grades fletch on Ember, not on the model Muse runs,
  so a parity result says fletch matches Muse with a cheaper model behind it. The next slot runs (on
  `docs/loop/KYLE.md`) are the first on Ember.

## Options

- **Chosen:** `muse-ember-1.1`. Cheap (about 1.3 times Contributor per call), Standard mode, the same request body.
- Rejected: another Contributor model. Meta lists none besides the two it removes.
- Rejected: `muse-spark-1.3` in Standard mode ($1.25, $0.15, $4.25). The model Muse runs, but about 28 times
  Contributor's cost per call; Kyle chose cheap over it.
- Rejected: `muse-ember-1.0` ($0.10, $0.004, $0.50 under 200K input). Older and dearer than 1.1.
- Rejected: default chat to GLM 5.3 Flash on Workers AI (`CHAT_PROVIDER=workers-ai`; retired 2026-11-20, DeepSeek V4.1
  Flash since D-0048). Cheap and keeps content on
  Cloudflare, but it is not a Muse model, and it remains one var away.
- Rejected: keep the Contributor id until it fails. Chat on staging and every slot run would break on 2026-12-16
  with no fallback, by design.
- Rejected (carried from D-0020): a hedge or fallback to Workers AI, and throwing from `modelConfig`.
