// Web search and places through Brave Search (D-0029): the person's own key, saved on the agent's key form as
// `cred://brave` and bound to api.search.brave.com, is placed by the Vault's egress module in Brave's
// `X-Subscription-Token` header (`connectors/manifest.ts`); the tools hold the reference, never the value. With no key
// saved, each tool is refused by its HostFeature code (HOST_SEARCH_UNAVAILABLE, HOST_PLACES_UNAVAILABLE) with the link
// that saves one. Brave's terms allow only transient storage of its results: each result is marked `transient`, so the
// chat store keeps a stub and, once the turn ends, only the addresses the agent's own words cited (`chat/store.ts`).
import { Type } from "@earendil-works/pi-ai";
import { unavailable } from "@qyvr/host";
import type { Namespace, ToolSpec } from "../tools/registry.ts";
import { SPILL_THRESHOLD } from "../tree/spill.ts";
import { type Egress, EgressRefusedError } from "./egress.ts";

export const BRAVE_API = "https://api.search.brave.com/res/v1";
export const BRAVE_HOST = "api.search.brave.com";
export const BRAVE_CRED = "cred://brave";
/** The agent's own key form, filled for Brave: the person types only the key. */
export const BRAVE_CONNECT = `/vault/capture?ref=${encodeURIComponent(BRAVE_CRED)}&host=${BRAVE_HOST}&header=x-subscription-token&prefix=&label=${encodeURIComponent("Brave Search API")}`;
/** What a stored result keeps (Brave's terms: no storing or caching beyond transient storage). */
export const NOT_KEPT = "Brave's results are not kept after this turn (its terms allow only transient storage).";
/** Kept a kilobyte under the spill threshold, in UTF-8 bytes as spill counts them, so a result never reaches the person's tree. */
const MAX_BYTES = SPILL_THRESHOLD - 1024;
const SNIPPET = 400;

const SearchParams = Type.Object({
  query: Type.String({ minLength: 1, maxLength: 400, description: "What to search the web for, as a search engine query." }),
  count: Type.Optional(Type.Integer({ minimum: 1, maximum: 10, description: "How many results (default 6)." })),
  freshness: Type.Optional(Type.Union([Type.Literal("pd"), Type.Literal("pw"), Type.Literal("pm"), Type.Literal("py")], { description: "Only pages from the past day (pd), week (pw), month (pm) or year (py)." })),
});
const PlacesParams = Type.Object({
  query: Type.String({ minLength: 1, maxLength: 200, description: "What kind of place, e.g. coffee shops, a pharmacy, a business's name." }),
  location: Type.String({ minLength: 2, maxLength: 120, description: "Where: 'city state country' in the US (san francisco ca united states), else 'city country' (tokyo japan); a neighbourhood may go in the query." }),
  count: Type.Optional(Type.Integer({ minimum: 1, maximum: 10, description: "How many places (default 6)." })),
});

type Hit = { title?: string; url?: string; description?: string; age?: string; page_age?: string; extra_snippets?: string[] };
type Day = { abbr_name?: string; full_name?: string; opens?: string; closes?: string };
type Place = {
  title?: string;
  url?: string;
  provider_url?: string;
  postal_address?: { displayAddress?: string };
  opening_hours?: { current_day?: Day[]; days?: Day[][] };
  contact?: { telephone?: string };
  rating?: { ratingValue?: number; bestRating?: number; reviewCount?: number };
  price_range?: string;
  timezone?: string;
};

const plain = (s: string | undefined, n = SNIPPET) => (s ?? "").replace(/<\/?strong>/g, "").replace(/\s+/g, " ").trim().slice(0, n);
const cap = (t: string) => {
  const bytes = new TextEncoder().encode(t);
  if (bytes.length <= MAX_BYTES) return t;
  // A character the cut splits is dropped whole, never kept as a replacement mark.
  return `${new TextDecoder().decode(bytes.subarray(0, MAX_BYTES - 64)).replace(/\uFFFD+$/, "")}\n[cut at ${MAX_BYTES} bytes]`;
};
/** A tool result whose words reach the model this turn only: the store keeps `kept` and, after the turn, the cited `urls`
 * (Brave's own addresses that survived the cut, taken whole, so one ending in ")" is never truncated by a parse). */
function transient(t: string, kept: string, addresses: Array<string | undefined> = []) {
  const textOut = cap(t);
  const urls = [...new Set(addresses.filter((u): u is string => !!u && textOut.includes(u)))];
  return { content: [{ type: "text" as const, text: textOut }], details: { transient: true, kept, urls } };
}

/** The place's own clock now, so "open now" is read against its hours at its local time (B-P10-11). */
export function localNow(timeZone: string | undefined, now: number): string | null {
  if (!timeZone) return null;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(now));
  } catch {
    return null;
  }
}

const spans = (days: Day[]) => days.filter((d) => d.opens && d.closes).map((d) => `${d.abbr_name ?? d.full_name ?? "?"} ${d.opens}-${d.closes}`).join(", ");
/** Today's hours as Brave gives them (holidays and split hours included), then the week's. */
const hoursLine = (h: Place["opening_hours"]) => {
  const today = spans(h?.current_day ?? []);
  const week = spans((h?.days ?? []).flat());
  return today || week ? [today && `today ${today}`, week && `week ${week}`].filter(Boolean).join("; ") : null;
};

/** GETs Brave's JSON through egress; a missing key is the feature's refusal, Brave's own refusals keep their status. */
async function brave(egress: Egress, purpose: string, feature: "search" | "places", url: string): Promise<unknown> {
  const r = await egress({ url, method: "GET", headers: [["accept", "application/json"], ["x-subscription-token", BRAVE_CRED]] }, purpose);
  if (!r.ok) {
    if (r.code === "EGRESS_CRED_UNKNOWN") {
      const off = unavailable(feature, `no Brave Search key is saved for you on this deploy, so nothing was searched; save one at ${BRAVE_CONNECT}`);
      throw new Error(`${off.code}: ${off.reason}`);
    }
    throw new EgressRefusedError(r);
  }
  // A 2xx body is search results, which may quote Brave's own error codes; only a refusal's body is read for them.
  if (r.status >= 200 && r.status <= 299) {
    try {
      return JSON.parse(r.body);
    } catch {
      throw new Error("CONNECTOR_BAD_JSON: Brave's answer was not JSON");
    }
  }
  if (r.status === 401 || r.status === 403 || /SUBSCRIPTION_TOKEN_INVALID/.test(r.body)) {
    const notGranted = /API_KEY_NOT_GRANTED|OPTION_NOT_IN_PLAN/.test(r.body);
    if (feature === "places" && notGranted) throw new Error(`HOST_PLACES_UNAVAILABLE: the saved Brave key's plan has no Place Search, so nothing was searched; its owner adds Place Search in Brave's dashboard`);
    throw new Error(`BRAVE_KEY_REFUSED: Brave answered ${r.status} to the saved key, so nothing was searched; save a working key at ${BRAVE_CONNECT}`);
  }
  if (r.status === 400 && feature === "places" && /OPTION_NOT_IN_PLAN/.test(r.body)) throw new Error("HOST_PLACES_UNAVAILABLE: the saved Brave key's plan has no Place Search, so nothing was searched; its owner adds Place Search in Brave's dashboard");
  if (/QUOTA_LIMITED|CREDIT_EXHAUSTED/.test(r.body)) throw new Error("BRAVE_QUOTA_SPENT: the saved Brave key's plan has used its credit for now, so nothing was searched; its owner adds credit or raises the limit in Brave's dashboard");
  if (r.status === 429) throw new Error("BRAVE_RATE_LIMITED: Brave asked to slow down (429), so nothing was searched; try again in a moment");
  if (r.status < 200 || r.status > 299) throw new Error(`BRAVE_HTTP_${r.status}: Brave answered ${r.status}, so nothing was searched`);
  try {
    return JSON.parse(r.body);
  } catch {
    throw new Error("CONNECTOR_BAD_JSON: Brave's answer was not JSON");
  }
}

export function braveNamespace(egress: Egress, now: () => number = Date.now): Namespace {
  const search: ToolSpec<typeof SearchParams> = {
    name: "web_search",
    kind: "observation",
    external: true,
    label: "Web search",
    description:
      "Search the web (Brave Search, with the person's own key) for a fact that changes or that you need a source for: news, prices, a population, a schedule, a product. Returns each page's title, address, age and excerpts; answer from them, name each page you rely on by its title with its exact address, and open one with the page reader when the excerpts are not enough. Refused HOST_SEARCH_UNAVAILABLE with the link to save a key when none is saved.",
    parameters: SearchParams,
    execute: async (_id, p) => {
      const q = new URLSearchParams({ q: p.query, count: String(p.count ?? 6), extra_snippets: "true", text_decorations: "false", ...(p.freshness ? { freshness: p.freshness } : {}) });
      const body = (await brave(egress, "web_search", "search", `${BRAVE_API}/web/search?${q}`)) as { web?: { results?: Hit[] }; news?: { results?: Hit[] } };
      const at = new Date(now()).toISOString();
      const hits = [...(body.news?.results ?? []).slice(0, 3), ...(body.web?.results ?? [])].filter((h) => h.url?.startsWith("https://") || h.url?.startsWith("http://")).slice(0, p.count ?? 6);
      const kept = `web_search for "${p.query.slice(0, 200)}" at ${at}: ${hits.length} result(s) from Brave. ${NOT_KEPT}`;
      if (!hits.length) return transient(`No results from Brave for "${p.query}" (searched ${at}).`, kept);
      const lines = hits.map((h, i) => {
        const age = h.age ?? h.page_age;
        const more = (h.extra_snippets ?? []).slice(0, 3).map((s) => `   - ${plain(s)}`);
        return [`${i + 1}. ${plain(h.title, 200)}${age ? ` (${age})` : ""}`, `   ${h.url}`, `   ${plain(h.description)}`, ...more].join("\n");
      });
      return transient(`Brave web results for "${p.query}", searched ${at}:\n${lines.join("\n")}`, kept, hits.map((h) => h.url));
    },
  };
  const places: ToolSpec<typeof PlacesParams> = {
    name: "places_search",
    kind: "observation",
    external: true,
    label: "Places search",
    description:
      "Find businesses and places near a location (Brave Place Search, with the person's own key): each place's name, exact address, opening hours by day, phone, rating, site and the local time at the place now. Name only places it returned, each by its exact address; say a place is open now only when its hours cover the local time it gives, and say when that was read. Refused HOST_PLACES_UNAVAILABLE with the link to save a key when none is saved.",
    parameters: PlacesParams,
    execute: async (_id, p) => {
      const q = new URLSearchParams({ q: p.query, location: p.location, count: String(p.count ?? 6) });
      const body = (await brave(egress, "places_search", "places", `${BRAVE_API}/local/place_search?${q}`)) as { results?: Place[] };
      const at = new Date(now()).toISOString();
      const list = (body.results ?? []).slice(0, p.count ?? 6);
      const kept = `places_search for "${p.query.slice(0, 120)}" in ${p.location.slice(0, 120)} at ${at}: ${list.length} place(s) from Brave. ${NOT_KEPT}`;
      if (!list.length) return transient(`No places from Brave for "${p.query}" in ${p.location} (read ${at}).`, kept);
      const lines = list.map((pl, i) => {
        const local = localNow(pl.timezone, now());
        const hours = hoursLine(pl.opening_hours);
        const rating = pl.rating?.ratingValue !== undefined ? `${pl.rating.ratingValue}/${pl.rating.bestRating ?? 5}${pl.rating.reviewCount ? ` from ${pl.rating.reviewCount} reviews` : ""}` : null;
        return [
          `${i + 1}. ${plain(pl.title, 200)}`,
          `   address: ${pl.postal_address?.displayAddress ?? "(none given)"}`,
          `   hours: ${hours ?? "(none given; open or closed cannot be said)"}`,
          `   local time there now: ${local ? `${local} (${pl.timezone})` : "(unknown; open or closed cannot be said)"}`,
          ...(pl.contact?.telephone ? [`   phone: ${pl.contact.telephone}`] : []),
          ...(rating ? [`   rating: ${rating}`] : []),
          ...(pl.price_range ? [`   price: ${pl.price_range}`] : []),
          ...(pl.url ? [`   site: ${pl.url}`] : []),
          ...(pl.provider_url ? [`   listing: ${pl.provider_url}`] : []),
        ].join("\n");
      });
      return transient(`Brave places for "${p.query}" in ${p.location}, read ${at}:\n${lines.join("\n")}`, kept, list.flatMap((pl) => [pl.url, pl.provider_url]));
    },
  };
  return { name: "search", description: "search the web and find places (Brave Search, with the person's own key)", deferral: "eager", tools: [search, places] as ToolSpec[] };
}
