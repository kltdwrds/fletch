// The Approvals tab judges a standing grant's expiry by the server's clock, never the browser's (F25, T-P15-06's
// time-bomb): `/app/approvals` carries the deploy's `now`, the clock the grant's `expires_at` was set on, and the
// panel's script compares against it. Both directions are planted: a grant in force on the server's clock but past on
// the real one still offers Revoke, and one expired on the server's clock but in the future on the real one does not.
import { describe, expect, it } from "vitest";
import { type AppDirectory, appRoutes } from "../../packages/agent/src/http/app-routes.ts";
import { ada } from "./support/authority-world.ts";
import { type El, page } from "./support/page-harness.ts";

const DAY = 86_400_000;
const GRANT = "g_0123456789abcdef0123456789abcdef";
const settle = async () => {
  for (let i = 0; i < 40; i++) await new Promise((r) => setImmediate(r));
};
const find = (root: El, pred: (e: El) => boolean): El[] => [...(pred(root) ? [root] : []), ...root.children.flatMap((c) => find(c, pred))];

/** The Approvals tab drawn over one decided card whose standing grant expires at `expiresAt`, the server's clock at `now`. */
async function tab(now: number, expiresAt: number) {
  const decided = { id: "h1", title: "Share a file", status: "Allowed your agent for 30 days; it ran.", state: "done", at: now - 60_000, dest: "a.example.test", lines: [], standing: GRANT, chatId: "c", chatTitle: "Chat" };
  const p = await page({
    onSend() {},
    fetch: async (path) => {
      if (path === "/app/approvals") return new Response(JSON.stringify({ ok: true, cards: [], decided: [decided], unread: [], now }));
      if (path === "/api/grants") return new Response(JSON.stringify({ grants: [{ id: GRANT, expires_at: expiresAt, revoked_at: null }] }));
      return null;
    },
  });
  await p.byId("open-agent").onclick?.();
  await p.byId("panel-tab-approvals").onclick?.();
  await settle();
  const row = p.byId("approval-history").children.find((r) => r.dataset.card === "h1") as El;
  return { revoke: find(row, (e) => e.dataset.revoke !== undefined).length > 0, text: row.text() };
}

describe("[F25] the Approvals tab judges a grant's expiry by the server's clock", () => {
  it("the approvals route carries the deploy's injected clock", async () => {
    const now = Date.UTC(2020, 0, 1, 10, 0);
    const dir = { chats: async () => ({ ok: true, chats: [] }), cards: async () => [], now: () => now } as unknown as AppDirectory;
    const url = new URL("https://solo-sam.example/app/approvals");
    const body = (await ((await appRoutes(new Request(url), url, ada.email, dir)) as Response).json()) as { now: number };
    expect(body.now).toBe(now);
  });

  it("a grant in force on the server's clock offers Revoke though the real clock is past its expiry", async () => {
    const now = Date.UTC(2020, 0, 1, 10, 0);
    const t = await tab(now, now + 30 * DAY);
    expect(t.revoke).toBe(true);
    expect(t.text).not.toContain("This permission has expired.");
    // How long ago it was decided is the server's clock too: a minute, not years.
    expect(t.text).toContain("1m");
  });

  it("a grant expired on the server's clock offers no Revoke though the real clock is before its expiry", async () => {
    const now = Date.UTC(2999, 0, 1, 10, 0);
    const t = await tab(now, now - DAY);
    expect(t.revoke).toBe(false);
    expect(t.text).toContain("This permission has expired.");
  });
});
