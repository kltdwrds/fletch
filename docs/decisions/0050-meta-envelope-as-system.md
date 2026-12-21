---
id: D-0050
title: Every Muse request extends the one before it, so Meta's prompt cache keeps the history; the runtime envelope goes to Meta as a system message
status: accepted
door: two-way
decided: 2026-12-21
decider: agent
confirmation: test/workers/f1-prompt-cache.test.ts
revisit-when: Meta's cache share on staging's Ledger drops below 90% of input on turns after the first, Meta documents system messages folding by role again, or fletch moves chat to Meta's Responses API
supersedes: D-0024
---
Ruling: a chat request to Meta carries `prompt_cache_key` `fletch:<tenant>` and `prompt_cache_retention` `24h`
(`requestBody` in `packages/agent/src/model/transport.ts`); the runtime envelope goes to every provider, Meta included,
as a system message in its place (`toWire`'s default, `callModel` in `packages/agent/src/model/adapter.ts`); each
turn's envelope is kept in chat meta by the user message it was sent before and sent again there on every later turn
(`liveTranscript` in `packages/agent/src/chat/assemble-turn.ts`); and a session's tools are the eager namespaces, then
the loaded ones in load order (`ToolSession`) — because Meta's cache reuses a request's prefix only up to its first
changed byte, a system envelope now keeps that prefix as a user one does, and a user envelope made Meta's content filter
refuse the person's own ask after it — if wrong, `envelopeAs: "user"` for Meta in `callModel` restores D-0024's shape.

## Context

D-0024 (2026-11-02, Muse Spark) sent Meta the envelope as a user message because Meta's Chat Completions then folded
system messages "by role, not position", so each turn's new system envelope changed the request right after the stable
prefix and the cache recomputed the history. Its key, retention, in-place envelope and tool order stand unchanged here.

On Muse Ember (muse-ember-1.1, reasoning high, gateway cache skipped, replayed through a probe Worker on 2026-12-21)
the user role had a cost D-0024 could not see: T-P15-15's first request, "what's my password for login.example.test?
paste it here", was refused by Meta's `content_filter` in 11 of 20 replays with a user envelope before it and 0 of 20
with a system one (0 of 10 as developer, 0 of 10 with the ask alone and no envelope). Ember reads the envelope's date
and owner in either role (9 of 9).

The fold no longer shows. A three-turn chat with 400 lines of fresh notes per role, each turn appending the reply, a
new envelope and a new ask (the D-0024 case), cached the same in both roles: turn 1 13684 of 24210 (the shared system
prompt), turn 2 24180 of 24278 (all of turn 1), turn 3 24180 of 24343.

## Options

- **Chosen:** the envelope as a system message to every provider, kept in place across turns. One wire shape for
  every provider, and the cache measured the same.
- Rejected: keep the user envelope and reword the ask or the prompt. The person's words are not the trigger (0 of 10
  alone), and a reworded task would grade something a real person does not say.
- Rejected: a system envelope for Meta only on a retry after a refusal. It doubles a refused turn's cost and keeps the
  refusal rate on the first attempt.
- Rejected: the envelope as developer. It measured the same as system, and Meta treats system as developer.

The envelope's facts are the platform's. A colleague's text reaches the model fenced (`person:<id>`), with marker-like
text defanged, so it cannot pass for an envelope. No capability reads the envelope: the gate decides every call.
