---
id: D-0044
title: The meta chat route runs Muse Spark 1.3 in Standard mode, at standard prices, because Meta removes the Contributor variant on 2026-12-16
status: proposed
door: two-way
decided: 2026-12-12
decider: agent
kyle: money
confirmation: test/workers/f1-models.test.ts
revisit-when: Meta offers Muse Spark at a lower price again, the chat route's daily spend at standard prices passes the default budgets in normal use, or a cheaper Meta model passes P2's and P15's tier-2 must-haves
---
Ruling: under `CHAT_PROVIDER=meta` the chat route calls `muse-spark-1.3` (Standard mode), priced in the Ledger at
Meta's standard rates of $1.25 input, $0.15 cached input and $4.25 output a million tokens, in place of
`muse-spark-1.3-contributor` at $0.10, $0.002 and $0.20 — because Meta removes the Muse Spark 1.2 and 1.3 Contributor
models from its Model API on 2026-12-16 at 08:00 PT, after which every chat on the base config, staging's included,
and every real-model slot run would fail, and Standard mode is the same model Muse runs with the same 1M window and
image input — if wrong, the base config sets `CHAT_PROVIDER=workers-ai` (GLM 5.3 Flash) and chat leaves Meta.

This changes only which Meta model id D-0020's chat route names and what the Ledger charges for it. D-0020's other
rulings stand: two providers, no fallback model, invalid vars refused by name. Kyle holds it because it raises the
chat route's cost (`docs/loop/KYLE.md`). When he accepts it, D-0020 is superseded by this record for the model id.

## Context

- **The removal** is Meta's notice to Kyle, relayed 2026-12-12: the Contributor models leave the Model API on
  2026-12-16 at 08:00 PT, and calls to `muse-spark-1.3-contributor` fail after that. No public Meta page named the
  date when this record was written; Meta's geographic use policy (updated 2026-12-08) says it may remove models at
  any time.
- **The models** (dev.meta.ai/docs/muse-spark and /docs/pricing-rate-limits, read 2026-12-12): Muse Spark 1.3 is one
  model in two modes. Standard mode takes the same text and image input, has the same 1,048,576-token window and adds
  the `max` reasoning effort; Meta does not train on what is sent to it. The chat route stays at `low` effort.
- **Prices:** standard mode costs 12.5 times as much per uncached input token, 75 times per cached input token and
  21 times per output token. A chat turn that is mostly cached input (D-0024 measured 96.6% cached on a slot) costs
  roughly 20 to 40 times what it did (about 28 times in the estimate below), so D-0024's prompt cache now saves much more per token.
- **Rate limits** rise: 3,000 requests and 4M tokens a minute in Standard mode against 150 and 3M in Contributor mode.
- **Budgets:** the default caps ($2 a person and $20 a company a day, `DEFAULT_BUDGETS`) are unchanged here.
  An estimate from D-0024's slot measurement (17,448 input tokens, 96.6% cached, and say 500 output tokens) puts one
  model call at about $0.0054, against $0.00019 before; a tool-using turn of four or five calls is then about $0.02 to
  $0.03, so a person reaches $2 after roughly 70 to 100 such turns a day, where before the cap rarely bound.
  Raising them is a money decision, so it is Kyle's and is not made here.
- **Evidence:** every tier-2 result in `docs/plan-v2/evidence/results/` was played on the Contributor variant. Meta
  describes the two modes as the same model, so the results stand; the next slot runs (P1, P4, P11, P17 and others on
  `docs/loop/KYLE.md`) are the first on Standard mode.

## Options

- **Chosen:** `muse-spark-1.3` in Standard mode. Muse runs it, so parity evals keep measuring Muse's model, and chat
  content stops being training data.
- Rejected: `muse-spark-1.2` in Standard mode (the same price, the older model).
- Rejected: `muse-ember-1.1` ($0.07 input, $0.002 cached, $0.35 output; Standard mode only). Cheaper than Contributor
  Spark on input, but it is not the model Muse runs, and no tier-2 task has run on it. Worth measuring as its own
  record if the cost of Spark binds.
- Rejected: default chat to GLM 5.3 Flash on Workers AI (`CHAT_PROVIDER=workers-ai`, $0.15 input, $0.50 output).
  Cheapest, and keeps content on Cloudflare, but Kyle chose Muse Spark as the default on 2026-10-31 (D-0020) and the
  evals measure parity on Muse's model. It remains one var away.
- Rejected: keep the Contributor id until it fails. Chat on staging and every slot run would break on 2026-12-16 with
  no fallback (D-0020), by design.
