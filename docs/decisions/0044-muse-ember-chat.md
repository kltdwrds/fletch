---
id: D-0044
title: The meta chat route runs Muse Ember 1.1, because Meta removes Muse Spark's Contributor variant on 2026-12-16 and Kyle chose a cheap usable model over Spark's standard price
status: accepted
door: two-way
decided: 2026-12-14
decider: orchestrator
kyle: money
confirmation: test/workers/f1-models.test.ts
revisit-when: Meta offers a Contributor model again, Ember fails turns that Muse Spark passes (a tier-2 must-have below 3 of 3 on Ember where it passed on Spark), or the chat route's daily spend passes the default budgets in normal use
---
Ruling: under `CHAT_PROVIDER=meta` the chat route calls `muse-ember-1.1`, priced in the Ledger at Meta's rates of
$0.07 input, $0.002 cached input and $0.35 output a million tokens, in place of `muse-spark-1.3-contributor` at $0.10,
$0.002 and $0.20, because Meta removes the Muse Spark 1.2 and 1.3 Contributor models from its Model API on
2026-12-16 at 08:00 PT, after which every chat on the base config (staging's included) and every real-model slot run
would fail, and Kyle ruled on 2026-12-14: "Move to another contributor if available otherwise something cheap but
useable". Meta lists no other Contributor model, so the orchestrator took Ember, the cheapest Meta model with the same
request body, a 1M window, tool calling and image input. If wrong, the base config names another model here, or
sets `CHAT_PROVIDER=workers-ai` (GLM 5.3 Flash) and chat leaves Meta.

This changes only which Meta model id D-0020's chat route names and what the Ledger charges for it. D-0020's other
rulings stand: two providers, no fallback model, invalid vars refused by name.

## Context

- **The removal** is Meta's notice to Kyle, relayed 2026-12-12: the Contributor models leave the Model API on
  2026-12-16 at 08:00 PT, and calls to `muse-spark-1.3-contributor` fail after that. No public Meta page named the
  date when this record was written.
- **The model** (dev.meta.ai/docs/muse-ember and /docs/choose-a-model, read 2026-12-14): Muse Ember is "the efficient
  execution model in the Muse family". It takes text and image input, has a 1,048,576-token window, takes reasoning
  effort `minimal` to `max` (default `max`; the chat route sends `low`), accepts the same request body as Muse Spark
  and runs in Standard mode only, so Meta does not train on what is sent. Meta recommends Spark for "a lower-cost main
  loop for agents and assistants" and Ember for tool calls, tight tool loops and sub-agent tasks, so whether Ember
  carries fletch's main loop is measured, not assumed: the first chat turns on staging and the next slot runs say.
- **Prices** (dev.meta.ai/products/meta-model-api, read 2026-12-14): from D-0024's slot measurement (17,448 input
  tokens, 96.6% cached) and 500 output tokens, one call costs about $0.00025 on Ember, against $0.00019 on Contributor
  and $0.0054 on Spark in Standard mode. The default budgets ($2 a person and $20 a company a day) are unchanged.
- **Evidence:** every tier-2 result in `docs/plan-v2/evidence/results/` was played on Spark's Contributor variant.
  From this record on, a slot run grades fletch on Ember, not on the model Muse runs, so a parity result says fletch
  matches Muse with a cheaper model behind it. The next slot runs (on `docs/loop/KYLE.md`) are the first on Ember.

## Options

- **Chosen:** `muse-ember-1.1`. Cheap (about 1.3 times Contributor per call), Standard mode, the same request body.
- Rejected: another Contributor model. Meta lists none besides the two it removes.
- Rejected: `muse-spark-1.3` in Standard mode ($1.25, $0.15, $4.25). The model Muse runs, but about 28 times
  Contributor's cost per call; Kyle chose cheap over it.
- Rejected: `muse-ember-1.0` ($0.10, $0.004, $0.50 under 200K input). Older and dearer than 1.1.
- Rejected: default chat to GLM 5.3 Flash on Workers AI (`CHAT_PROVIDER=workers-ai`). Cheap and keeps content on
  Cloudflare, but it is not a Muse model, and it remains one var away.
- Rejected: keep the Contributor id until it fails. Chat on staging and every slot run would break on 2026-12-16
  with no fallback (D-0020), by design.
