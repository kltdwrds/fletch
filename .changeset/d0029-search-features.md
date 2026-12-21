---
"@qyvr/host": minor
---

`HostFeature` gains `search`, `places` and `imagegen` (D-0029), so a deploy without a search provider, a places provider or image generation refuses each by name: `HOST_SEARCH_UNAVAILABLE`, `HOST_PLACES_UNAVAILABLE`, `HOST_IMAGEGEN_UNAVAILABLE`.
