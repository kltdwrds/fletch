---
id: D-0048
title: Every non-chat route runs on a live Workers AI model, DeepSeek V4.1 Flash or Gemma 4, after Cloudflare retired GLM 5.3 Flash; a retired model fails the tests
status: accepted
door: two-way
decided: 2026-12-14
decider: orchestrator
kyle: money
confirmation: test/workers/f1-models.test.ts
revisit-when: Cloudflare retires either model (the watcher's route ping or a 410 in the Ledger says so), the builder's verified share on real builds drops below what P4's tasks pass under the fake, or a route's daily spend passes the default budgets in normal use
---
Ruling: the `subagent` (the artifact builder included), `job`, `compaction` and `caption` routes, and chat under
`CHAT_PROVIDER=workers-ai`, run on `@cf/deepseek-ai/deepseek-v4.1-flash-1214`; the `verifier` route (the memory
referee, offboarding and import checks included) runs on `@cf/google/gemma-4-26b-a4b-it`. The Ledger prices them at
their catalog prices ($0.30, $0.006 cached, $1.20 out; $0.10, $0.05 cached, $0.30 out, a million tokens), and the
economy tier is the Workers AI models the routes name, so it refuses only chat on Meta. Because Cloudflare retired
`@cf/zai-org/glm-5.3-flash`, every route's model, on 2026-11-20 (HTTP 410, code 5028), and the fake model took any id,
so every non-chat feature on staging has failed since while tests passed. Kyle chose a current Workers AI model for
these routes, not Ember (relayed 2026-12-14). If wrong, `ROUTES` in `packages/agent/src/model/routes.ts` names
another model and `PRICES` its price.

## Context

- **What was retired** (Workers AI, 2026-12-14): `glm-5.3-flash` and the unused `smoke` route's
  `deepseek-v4-pro-0813` both answer HTTP 410 "Model has been deprecated". The `smoke` route was a leftover from the
  repository's start that nothing called, so it is gone rather than repointed. The speech models and bge-base still
  answer.
- **The two models** (catalog entries, 2026-12-14): DeepSeek V4.1 Flash has a 1,048,576-token window, tool calling,
  vision and reasoning effort `none` to `max` (default `high`). Gemma 4 26B A4B has a 256,000-token window, tool
  calling and vision, and refuses an image under 10 px a side. Both stream usage as GLM did (each chunk's own tokens,
  then a closing total), so the Ledger's reader needs no change.
- **Tried on the real models** (2026-12-14, through the Cloudflare API): DeepSeek wrote the builder's tip-calculator
  page in one pass that `verifyPage` passes (10.7 KB, 53 s, 8,197 output tokens), took a tool call and captioned an
  8 px image; Gemma returned a correct verdict object in 3 s and captioned a 16 px image.

## Options

- **Chosen:** DeepSeek V4.1 Flash wherever a route writes, summarises or loops on tools, and Gemma 4 for the verdict.
  Compaction needs a window as long as Ember's, which only DeepSeek has; captions stay on DeepSeek because Gemma
  refuses small images.
- Rejected: Gemma 4 on every route. A third of the price, but its 256k window cannot hold a chat Ember can, and a
  person's small image would fail its caption.
- Rejected: DeepSeek on the verifier too. It works, at three times the price for a one-line answer.
- Rejected: Muse Ember on these routes. Kyle chose Workers AI for them.

## Consequences

- Per token, DeepSeek costs twice GLM's input and 2.4 times its output; the default budgets are unchanged.
- The fake model refuses a model the Workers AI catalog has retired with the 410 Workers AI sends
  (`test/support/fake-model.ts`), and a test fails when any route, tier or price names one, so the next retirement
  fails CI once it is listed there. Noticing one first is the watcher's daily route ping, which the harness stream
  is adding.
