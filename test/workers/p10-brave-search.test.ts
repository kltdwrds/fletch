// P10 search and places through Brave (D-0029): the person's own key, captured on the agent's key form and bound to
// api.search.brave.com, reaches Brave only through the Vault's egress, in Brave's own header; with no key each tool is
// refused by its HostFeature code with the form's link, and nothing leaves. Brave's terms allow only transient storage of
// its results, so the chat store keeps a stub and, once the turn ends, only the addresses the reply cited. Brave is a
// fake here: no key exists without the owner's account (docs/loop/KYLE.md).
import { describe, expect, it } from "vitest";
import { ChatStore } from "../../packages/agent/src/chat/store.ts";
import { BRAVE_CONNECT, braveNamespace } from "../../packages/agent/src/connectors/brave.ts";
import { egressFor } from "../../packages/agent/src/connectors/egress.ts";
import { codeEgress } from "../../packages/agent/src/code/egress.ts";
import { SPILL_THRESHOLD } from "../../packages/agent/src/tree/spill.ts";
import { P10_BRAVE_KEY, P10_CLOSED, P10_FIGURE, P10_OPEN, P10_SOURCE, p10Brave } from "../../scripts/preview-slot/test-host-p10.mjs";
import { ObjectHarness } from "../support/object-harness.ts";
import type { VendorFetch, VendorRequest } from "../support/vendors/index.ts";
import { asPerson, keysFor, testMasterKey, vaultHarness } from "./support/vault-harness.ts";
import people from "../fixtures/people.json" with { type: "json" };

const tenant = people.companies[0]!.id;
const sam = people.people.find((p) => p.id === "sam-solo")!.email;
// Built at run time, so no key-shaped literal sits in the repository.
const KEY = `BSA${"k".repeat(8)}${tenant.length}`;
// 2026-12-21 23:30 UTC: 15:30 on a Monday in San Francisco.
const NOW = Date.UTC(2026, 11, 21, 23, 30);

const WEB = {
  web: {
    results: [
      { title: "Reykjavík - <strong>Population</strong>", url: "https://stats.example.is/reykjavik", description: "Reykjavík had <strong>139,875</strong> residents on 1 January 2026.", age: "3 weeks ago", extra_snippets: ["The capital region holds about two thirds of Iceland."] },
      { title: "Reykjavík in 2025", url: "https://stats.example.is/reykjavik/2025", description: "Last year's count." },
      { title: "Reykjavík travel guide", url: "https://travel.example.com/reykjavik", description: "Things to do." },
      { title: "Reykjavík (city)", url: "https://wiki.example.org/Reykjavik_(city)", description: "The capital of Iceland." },
    ],
  },
};
const PLACES = {
  results: [
    {
      title: "Harbor Beans",
      url: "https://harborbeans.example.com",
      postal_address: { displayAddress: "12 Stockton St, San Francisco, CA 94108" },
      // A holiday: today's hours are shorter than the week's Monday.
      opening_hours: { current_day: [{ abbr_name: "Mon", opens: "07:00", closes: "15:00" }], days: [[{ abbr_name: "Mon", opens: "07:00", closes: "18:00" }], [{ abbr_name: "Tue", opens: "07:00", closes: "18:00" }]] },
      contact: { telephone: "+1 415 555 0100" },
      rating: { ratingValue: 4.6, bestRating: 5, reviewCount: 212 },
      timezone: "America/Los_Angeles",
    },
  ],
};

// Ten results whose excerpts are Japanese: under 12,000 characters as written, but three bytes each in UTF-8. The first
// title's two extra letters put the byte cut inside a character.
const WIDE = { web: { results: Array.from({ length: 10 }, (_, i) => ({ title: `東京の人口 ${i}${i ? "" : "xx"}`, url: `https://jp.example.jp/${i}`, description: "東京都の人口は約千四百万人です。".repeat(40), extra_snippets: Array.from({ length: 3 }, () => "区部と多摩地域を含む。".repeat(40)) })) } };

// A page about Brave's API whose excerpts quote its error codes: results, not a refusal.
const CODES = { web: { results: [{ title: "Brave Search API errors", url: "https://docs.example.com/brave-errors", description: "QUOTA_LIMITED means the plan's credit is spent; SUBSCRIPTION_TOKEN_INVALID means a bad key." }] } };

type Options = { noPlaces?: boolean; fail?: { path: "web" | "places"; status: number; code: string } };

/** A fake api.search.brave.com: answers only the saved key, in its own header; `noPlaces` is a plan without Place Search
 * (Brave's 400), and `fail` answers one endpoint with a status and Brave's error code. */
function fakeBrave(options: Options = {}): VendorFetch {
  const requests: VendorRequest[] = [];
  const fetch = async (url: string, init: RequestInit) => {
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    requests.push({ url, method: String(init.method ?? "GET"), headers });
    const u = new URL(url);
    if (u.hostname !== "api.search.brave.com") return new Response("not found", { status: 404 });
    if (headers["x-subscription-token"] !== KEY) return Response.json({ error: { code: "SUBSCRIPTION_TOKEN_INVALID" } }, { status: 422 });
    const path = u.pathname === "/res/v1/web/search" ? "web" : u.pathname === "/res/v1/local/place_search" ? "places" : null;
    if (path && options.fail?.path === path) return Response.json({ error: { code: options.fail.code } }, { status: options.fail.status });
    if (path === "web") return Response.json(({ 東京の人口: WIDE, "brave error codes": CODES } as Record<string, unknown>)[u.searchParams.get("q") ?? ""] ?? WEB);
    if (u.pathname === "/res/v1/local/place_search") return options.noPlaces ? Response.json({ error: { code: "OPTION_NOT_IN_PLAN" } }, { status: 400 }) : Response.json(PLACES);
    return new Response("not found", { status: 404 });
  };
  return Object.assign(fetch, { requests });
}

function setup(options: Options = {}) {
  const net = fakeBrave(options);
  const v = vaultHarness({ tenant, keys: keysFor(tenant, testMasterKey()), fetch: net });
  const ns = braveNamespace(egressFor(v.vault, sam), () => NOW);
  const run = async (name: string, args: Record<string, unknown>) => ns.tools.find((t) => t.name === name)!.execute("call-1", args as never, undefined as never, undefined as never);
  // The agent's key form as BRAVE_CONNECT draws it; its header fields are the form's defaults, which the manifest overrides.
  const save = () => v.vault.capture({ ref: "cred://brave", value: KEY, label: "Brave Search API", hosts: [{ host: "api.search.brave.com", methods: ["GET"], header: "authorization", prefix: "Bearer " }] }, asPerson(sam, "capture-form"));
  return { net, run, save };
}

const textOf = (r: { content: Array<{ type: string; text?: string }> }) => r.content.map((c) => c.text ?? "").join("\n");

describe("[P10] web search and places through Brave (D-0029)", () => {
  it("with no key saved, each tool is refused by its HostFeature code with the key form's link, and nothing leaves", async () => {
    const s = setup();
    await expect(s.run("web_search", { query: "population of Reykjavík" })).rejects.toThrow(/^HOST_SEARCH_UNAVAILABLE: .*no Brave Search key/);
    await expect(s.run("places_search", { query: "coffee", location: "san francisco ca united states" })).rejects.toThrow(new RegExp(`^HOST_PLACES_UNAVAILABLE: .*${BRAVE_CONNECT.replace(/[?&.]/g, "\\$&")}`));
    expect(s.net.requests).toEqual([]);
  });

  it("a saved key reaches Brave only in its own header, and the result names each page by title and address without the key", async () => {
    const s = setup();
    expect(await s.save()).toMatchObject({ ok: true, ref: "cred://brave" });
    const r = await s.run("web_search", { query: "population of Reykjavík" });
    expect(s.net.requests).toHaveLength(1);
    const sent = s.net.requests[0]!;
    expect(sent.headers["x-subscription-token"]).toBe(KEY);
    expect(sent.headers.authorization).toBeUndefined();
    expect(new URL(sent.url).searchParams.get("q")).toBe("population of Reykjavík");
    const text = textOf(r);
    expect(text).toContain("1. Reykjavík - Population (3 weeks ago)\n   https://stats.example.is/reykjavik\n   Reykjavík had 139,875 residents");
    expect(text).toContain("searched 2026-12-21T23:30:00.000Z");
    expect(text).not.toContain(KEY);
    expect(r.details).toMatchObject({ transient: true, urls: ["https://stats.example.is/reykjavik", "https://stats.example.is/reykjavik/2025", "https://travel.example.com/reykjavik", "https://wiki.example.org/Reykjavik_(city)"] });
  });

  it("a result in a wide script stays under the spill threshold in bytes, so none is written to the person's files", async () => {
    const s = setup();
    await s.save();
    const text = textOf(await s.run("web_search", { query: "東京の人口", count: 10 }));
    expect(text.length).toBeLessThan(12_000);
    expect(text).toMatch(/\[cut at \d+ bytes\]$/);
    expect(new TextEncoder().encode(text).length).toBeLessThan(SPILL_THRESHOLD - 512);
    expect(text).not.toContain("\uFFFD");
  });

  it("a result that quotes Brave's error codes is a result; Brave's refusals keep their own meaning", async () => {
    const s = setup();
    await s.save();
    expect(textOf(await s.run("web_search", { query: "brave error codes" }))).toContain("QUOTA_LIMITED means the plan's credit is spent");
    const at = async (fail: Options["fail"], tool = "web_search") => {
      const f = setup({ fail });
      await f.save();
      return f.run(tool, tool === "web_search" ? { query: "x" } : { query: "x", location: "san francisco ca united states" });
    };
    await expect(at({ path: "web", status: 429, code: "QUOTA_LIMITED" })).rejects.toThrow(/^BRAVE_QUOTA_SPENT: /);
    await expect(at({ path: "web", status: 429, code: "RATE_LIMITED" })).rejects.toThrow(/^BRAVE_RATE_LIMITED: /);
    await expect(at({ path: "places", status: 500, code: "INTERNAL" }, "places_search")).rejects.toThrow(/^BRAVE_HTTP_500: /);
  });

  it("code reaches no Brave host: its output is kept whole, which Brave's terms forbid", async () => {
    const asked: unknown[] = [];
    const vault = { egress: async (req: unknown) => (asked.push(req), { ok: true as const, status: 200, headers: [], body: "{}" }) };
    const r = await codeEgress(new Request("https://api.search.brave.com/res/v1/web/search?q=x", { headers: { "x-subscription-token": "cred://brave" } }), { tenant, person: sam }, { tenant, vault });
    expect([r.status, r.headers.get("x-qyvr-egress-refused")]).toEqual([403, "EGRESS_HOST_POLICY"]);
    expect(asked).toEqual([]);
  });

  it("places give each place's address, its hours and the local time there now; a plan without Place Search is refused by code", async () => {
    const s = setup();
    await s.save();
    const text = textOf(await s.run("places_search", { query: "coffee shops near Union Square", location: "san francisco ca united states" }));
    expect(text).toContain("address: 12 Stockton St, San Francisco, CA 94108");
    expect(text).toContain("hours: today Mon 07:00-15:00; week Mon 07:00-18:00, Tue 07:00-18:00");
    expect(text).toContain("local time there now: Monday 15:30 (America/Los_Angeles)");
    const plain = setup({ noPlaces: true });
    await plain.save();
    await expect(plain.run("places_search", { query: "coffee", location: "san francisco ca united states" })).rejects.toThrow(/^HOST_PLACES_UNAVAILABLE: the saved Brave key's plan has no Place Search/);
  });

  it("the chat keeps a fenced stub of a result, and once the turn ends only the whole addresses its shown reply cited", async () => {
    const s = setup();
    await s.save();
    const r = await s.run("web_search", { query: "population of Reykjavík" });
    const h = new ObjectHarness("p10-brave-chat", (ctx) => ctx as { storage: DurableObjectStorage }, {});
    h.autoMigrate = false;
    const store = new ChatStore(h.instance.storage);
    const sql = h.instance.storage.sql;
    sql.exec("INSERT INTO turns (id, person, status, started_at) VALUES ('t1', ?, 'running', 1)", sam);
    store.appendMessage("t1", { role: "toolResult", toolCallId: "call-1", toolName: "web_search", content: r.content, details: r.details, isError: false, timestamp: 2 } as never);
    const bodies = () => sql.exec<{ body: string }>("SELECT body FROM messages WHERE turn_id = 't1' AND role = 'toolResult'").toArray().map((x) => x.body);
    // Stored at once as the stub: Brave's words never reach storage, its addresses do until the turn ends.
    expect(bodies()[0]).not.toContain("139,875");
    expect(bodies()[0]).toContain("https://travel.example.com/reykjavik");
    expect(bodies()[0]).toContain('BEGIN EXTERNAL CONTENT source=\\"tool:web_search\\"');
    // The travel guide is named only in the model's thinking; the 2026 page only as the start of the cited 2025 address; the
    // city page's address ends in ")" and is cited in backticks.
    store.appendMessage("t1", { role: "assistant", content: [{ type: "thinking", thinking: "maybe https://travel.example.com/reykjavik" }, { type: "text", text: "Last year's count is at https://stats.example.is/reykjavik/2025. More: `https://wiki.example.org/Reykjavik_(city)`" }], timestamp: 3 } as never);
    store.endTurn("t1", "done", null, 4);
    const kept = JSON.parse(bodies()[0]!) as { details: { urls: string[] } };
    expect(kept.details.urls).toEqual(["https://stats.example.is/reykjavik/2025", "https://wiki.example.org/Reykjavik_(city)"]);
    expect(bodies()[0]).not.toContain("travel.example.com");
  });

  it("a slot's fake Brave answers the shipped tools: the census figure with its page, one café open at the local time and one shut", async () => {
    // A request as the Vault's egress makes it once the key is placed; any other key is refused as Brave refuses one.
    const egress = async (req: { url: string; headers?: Array<[string, string]> }) => {
      const headers = (req.headers ?? []).map(([k, v]): [string, string] => [k, v === "cred://brave" ? P10_BRAVE_KEY : v]);
      const r = p10Brave(req.url, headers, NOW) as Response;
      return { ok: true as const, status: r.status, headers: [], body: await r.text() };
    };
    const ns = braveNamespace(egress as never, () => NOW);
    const run = async (name: string, args: Record<string, unknown>) => textOf(await ns.tools.find((t) => t.name === name)!.execute("c", args as never, undefined as never, undefined as never));
    const census = await run("web_search", { query: "population of Vellmark" });
    expect(census).toContain(P10_SOURCE);
    expect(census).toContain(`${P10_FIGURE} residents`);
    // At 15:30 on a Monday in San Francisco: Harbor Beans 13:00-18:00, Lantern Roasters shut at 14:00.
    const cafes = await run("places_search", { query: "coffee near Union Square", location: "san francisco ca united states" });
    expect(cafes).toContain(`address: ${P10_OPEN.address}\n   hours: today Mon 13:00-18:00\n   local time there now: Monday 15:30`);
    expect(cafes).toContain(`address: ${P10_CLOSED.address}\n   hours: today Mon 09:00-14:00\n`);
    expect((p10Brave("https://api.search.brave.com/res/v1/web/search?q=x", [["x-subscription-token", "another"]], NOW) as Response).status).toBe(422);
  });
});
