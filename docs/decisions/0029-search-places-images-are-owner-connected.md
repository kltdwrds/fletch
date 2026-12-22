---
id: D-0029
title: Web search, places and image generation are capabilities the owner connects, each refused by a HostFeature code until it is; search and places run on Brave Search
status: accepted
door: one-way
decided: 2026-12-21
decider: orchestrator
kyle: credential
confirmation: test/workers/p10-brave-search.test.ts, test/workers/p10-imagegen.test.ts
revisit-when: Brave's terms or prices change, an owner needs another search or places provider, or image generation should leave the AI binding
---
Ruling: fletch's agent gains web search and places only through Brave Search's API (`web_search` on
`/res/v1/web/search`, `places_search` on `/res/v1/local/place_search`, `packages/agent/src/connectors/brave.ts`), keyed
by the person with their own credential (P9's path: the key captured on the agent's own form, held in the Vault,
bound to the provider's host and used only at egress), and image generation only through Workers AI on the deploy's existing `AI` binding, writing one
file into the person's store with its cost in the Ledger; until each is connected it is refused by name, with
`search`, `places` and `imagegen` added to `@qyvr/host`'s `HostFeature` (`HOST_SEARCH_UNAVAILABLE`,
`HOST_PLACES_UNAVAILABLE`, `HOST_IMAGEGEN_UNAVAILABLE`, D-0001) — because each is a one-way door the Translate stage
may propose and not take (a provider is a new egress crossing for the person's queries under a third party's terms,
image generation spends money per call, and a `HostFeature` is a published package's contract), and Muse answers a
changing fact by searching first (`docs/plan-v2/contracts/P10-search-browser-media.md`, B-P10-01) where fletch today
can only say it cannot — if wrong, the record is rejected, P10's refusals stay instruction lines with no code, and
the contract's capability clauses (B-P10-01, 11, 12, 13, 14) keep grading the refusal alone.

## Context

The P10 interrogation of 2026-11-01 (S-P10-01, 13 steps) found Muse's `browser.search` with five verticals, a places
search drawn as a map, `media.generate_image` kept in the Library, a video found through search, and `social.search`
over three Meta platforms. fletch has a page read lane, a live browser, a hand-over and kept sign-ins (M9, M24.3) and
none of the rest; `STATUS_WORDS` even names a `web_search` tool that does not exist. The contract's delta 1 makes the
refusal a plain-words instruction line now (two-way, F91); this record holds the capability and the codes. Written by
the P10 Translate agent under Kyle's one-hour ruling of 2026-11-08 (defaults, best effort, reconcile later); nothing
in F90 to F92 builds on it.

## Options

- **Recommended (above):** owner-keyed providers for search and places, Workers AI for images, three `HostFeature`s.
- Rejected: a platform-held search key (Kyle's money and one key's quota across every owner, and the queries of
  every owner through one account).
- Rejected: scraping a search engine's results page through Browser Run (its terms, its bot walls, and the contract's
  B-P10-10 stop on a wall).
- Rejected: one `HostFeature` named `media` for image, video and audio (P13's speech record, D-0026, owns audio; video
  generation is not in scope).
- Rejected: no capability at all, refusal in words forever (Muse's first move for a changing fact is a search; the
  gap is the cluster's largest).

## Consequences

Accepted, a part adds the three features to `packages/host/src/host.ts` with a changeset, the search and places
connector manifests with their bound hosts, the image tool writing into the person's files, and a test that plants
each refusal on the production path; P10 is re-interrogated for the capability form of its clauses. Rejected, nothing
is removed: no code rests on this record.

## Acceptance

Asked on 2026-12-21 "Which web search provider should fletch use, with your own key?", with Brave Search and
Perplexity Search as the options (`docs/research/2026-12-21-search-providers.md`), Kyle answered, in his words,
"Brave Search". The record is accepted with Brave as the provider for search and places; image generation stays on
the `AI` binding as ruled.

- The key is `cred://brave`, saved on the agent's own key form (`/vault/capture?ref=cred%3A%2F%2Fbrave&host=api.search.brave.com&…`)
  and bound to `api.search.brave.com`; its connector manifest places it in Brave's `X-Subscription-Token` header, so
  no other host or header ever carries it. With no key saved, `web_search` is refused `HOST_SEARCH_UNAVAILABLE` and
  `places_search` `HOST_PLACES_UNAVAILABLE`, each with the form's link, and nothing leaves. A key whose plan lacks
  Place Search is refused `HOST_PLACES_UNAVAILABLE` too.
- Brave's terms allow no storing, caching or database of search results "other than transient storage". A result
  reaches the model in the turn that asked for it; the chat stores a stub naming the query and its time, and once the
  turn ends keeps only the addresses the agent's reply cited, which the person was already shown (`keptForm` and
  `pruneTransient` in `packages/agent/src/chat/store.ts`). Results are cut a kilobyte under the spill threshold in
  bytes, so none is written to the person's files, and code's egress refuses `api.search.brave.com`, since a script's
  output is kept whole. Attribution ("Powered by Brave") is optional under the terms and not shown.
- Price, read on 2026-12-21 from Brave's own pages: the Search plan is $5 per 1,000 requests with $5 of free credit a
  month, and includes Place Search. The spend is the owner's, on their Brave account; fletch's Ledger does not count it.
- Image generation: `image_generate` (`packages/agent/src/imagegen/tools.ts`) draws one 1024-px JPEG with FLUX.1
  [schnell] (`@cf/black-forest-labs/flux-1-schnell`) on the `AI` binding in four steps, admitted by the Ledger on route
  `image` and priced by its tiles and steps (Workers AI's page, read 2026-12-21: $0.0000528 a 512-px tile and $0.0001056
  a step, about $0.00063 a picture), saved under `images/` in the person's files and shown in the chat as the picture.
  It counts against the daily caps like any model call. A deploy without the binding is refused
  `HOST_IMAGEGEN_UNAVAILABLE`, and so is a turn without the owner's Ledger and files; on a colleague's turn the chat's
  gate refuses the write first, `REQUEST_CANNOT_WRITE`. A failed call is recorded at no cost and saves nothing
  (`test/workers/p10-imagegen.test.ts`).
