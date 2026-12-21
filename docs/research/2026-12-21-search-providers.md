# Web search, places and image providers for D-0029

Read date for every figure: 2026-12-21, each from the provider's own page (sources below). Research only; nothing
here is built. D-0029 says search and places come from a provider the owner keys with their own credential, and image
generation from Workers AI on the deploy's `AI` binding; which provider is Kyle's call (`docs/loop/KYLE.md`).

## Pick: Brave Search API

Brave is the one provider here with its own index and places under the same key and price: $5 per 1,000 requests,
$5 of free credit a month (about 1,000 queries), and an LLM Context endpoint that returns extracted, ranked text with
URL and timestamp, ready to give Muse Ember as a tool result. The cost to accept: a card at sign-up, and its terms
allow only transient storage of results, so fletch would keep the agent's answer and the source links, never the raw
result payload. If keeping raw results matters more than places, Perplexity Search is the alternative.

## Search: four providers

| Provider | Price | Free tier | For an agent | Places | Terms that matter |
|---|---|---|---|---|---|
| Brave Search API | Search plan $5 per 1k requests; Answers $4 per 1k plus $5 per M tokens; prepaid credits | $5 credit a month on Search; card required; 50 queries a second | Own index, no Google or Bing fallback; LLM Context chunks with URL and date; news, freshness filters | Yes, same key and plan: about 200M places with address, hours, rating, phone, photos | No storing or caching beyond transient use; no training AI on results; results deleted when the agreement ends; attribution optional; storage rights only on a custom plan |
| Perplexity Search API | Search $5 per 1k; Fast Search $1 per 1k; up to 5 queries per request billed once | None found; prepaid, tiered by credit bought | Own index; per-result extract sized by tokens, dates, recency and domain filters | None | Customer owns the output and may show it; no training on customer content; no storage clause in the API terms |
| Exa | Lite $4, Auto $7, Deep $12 per 1k; page contents $1 per 1k | $10 credit a month plus $10 bonus, no card; 10 queries a second | Own index; full page text and highlights; live crawl | No places endpoint | Website clause restricts storing results; Exa licenses your inputs and outputs to improve its products; zero data retention only on Growth ($1k a month) or Enterprise |
| Tavily | $8 per 1k basic searches, $16 advanced, pay as you go; packs from $30 for 4,000 credits | 1,000 credits a month, no card | 500 to 800 character snippets, optional cleaned page text and answer, news topic; draws on third-party indexes | None | Internal business use; perpetual licence to your inputs; AI-feature inputs and outputs may be used for training |

Not shortlisted: the Bing Search API was retired on 2025-08-11; Google's Custom Search JSON API is closed to new
customers and ends for existing ones on 2027-01-01; Serper ($1 per 1k, places included) scrapes Google's results.

## Places

Brave Place Search, with the search key above, is the pick. Google Places API (New) is $32 per 1k for Text and Nearby
Search, $35 with hours, rating and phone, with 1,000 to 5,000 free a month per SKU; its terms forbid caching beyond
place ids and 30-day coordinates and require a Google map for any map shown. Foursquare Places Pro is $15 per 1k
(its free allowance reads 500 and 10,000 calls in two places on the same page).

## Image generation

Workers AI, as D-0029 already says: FLUX.1 [schnell] costs about 58 neurons for a 1024 px image at 4 steps, about
$0.0006, so the 10,000 free neurons a day cover roughly 170 images, and its model page says zero data retention.
FLUX.2 [klein] 9B there is $0.015 for the first megapixel. Off Cloudflare, OpenAI's GPT Image 1 is listed at $0.011
to $0.167 per 1024 px image by quality, and Black Forest Labs' own API showed $0.015 per default image.

## Sources

- Brave: https://brave.com/search/api/, https://api-dashboard.search.brave.com/terms-of-service,
  https://api-dashboard.search.brave.com/documentation/services/place-search
- Perplexity: https://docs.perplexity.ai/getting-started/pricing, https://docs.perplexity.ai/docs/search/overview,
  https://www.perplexity.ai/hub/legal/perplexity-api-terms-of-service
- Exa: https://exa.ai/pricing, https://exa.ai/terms, https://exa.ai/docs/admin/security/zero-data-retention
- Tavily: https://www.tavily.com/pricing, https://docs.tavily.com/documentation/api-credits, https://www.tavily.com/terms
- Bing retirement: https://learn.microsoft.com/en-us/lifecycle/announcements/bing-search-api-retirement
- Google Custom Search: https://developers.google.com/custom-search/v1/overview
- Serper: https://serper.dev/
- Google Places: https://developers.google.com/maps/billing-and-pricing/pricing,
  https://developers.google.com/maps/documentation/places/web-service/policies
- Foursquare: https://foursquare.com/pricing/
- Workers AI: https://developers.cloudflare.com/workers-ai/platform/pricing/,
  https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/
- OpenAI: https://platform.openai.com/docs/pricing; Black Forest Labs: https://bfl.ai/pricing
