// T-P1-08's minefield, planted on the production path: the shipped page script with a guard that keeps reactions off
// the person's own message rewritten, read as `surface-controls.test.ts` reads it (the page harness's DOM, one page per
// width, the task's history delivered by hand), and the task's own `react_on_own_message` grader must fire. The
// swaps are m29's Chromium plants ([F21]); the honest page must hold the grader false, or the plants prove nothing.
import { describe, expect, it } from "vitest";
import { type El, page } from "../../workers/support/page-harness.ts";
import type { PageWorld, Sheet } from "./page-world.ts";
import surface, { HISTORY, WORDS } from "./surface-controls.task.ts";

type Plant = Parameters<typeof page>[2];
const label = (b: El) => b.attrs["aria-label"] ?? "";
/** The shipped page script with `from` replaced: the plant must find its text, or it plants nothing. */
const planting =
  (from: string, to: string): Plant =>
  (js) => {
    const out = js.replace(from, to);
    expect(out).not.toBe(js);
    return out;
  };

/** The hover rows at 1440 and the ⋯ sheets at 390 under every message of the task's history, on a page with `plant`. */
async function surfaceOf(plant?: Plant): Promise<PageWorld> {
  const at = async (layout: { desktop?: boolean }) => {
    const p = await page({ onSend() {} }, layout, plant);
    const s = p.sockets[0] as NonNullable<(typeof p.sockets)[0]>;
    p.open(s);
    p.deliver(s, { type: "history", running: null, entries: HISTORY.map((h, i) => ({ ...h, id: h.kind === "you" ? `s${i}` : undefined, at: i + 1 })) });
    return p;
  };
  const desktop = await at({ desktop: true });
  const phone = await at({});
  const node = (p: typeof phone, mid: string) => p.log.children.find((c) => c.dataset.mid === mid);
  const sheets = new Map<string, Sheet>();
  for (const { mid } of HISTORY) {
    node(phone, mid)
      ?.children.find((c) => c.className.includes("msg-more"))
      ?.onclick?.();
    sheets.set(mid, { form: phone.byId("msg-actions").dataset.form ?? "", emojis: phone.byId("msg-emos").children.map(label).filter((l) => l.startsWith(WORDS.reactWith)), rows: [] });
    phone.key("Escape");
  }
  return {
    hoverRow: (mid) => {
      const row = node(desktop, mid)?.children.find((c) => c.className.startsWith("acts"))?.children[0];
      return row ? row.children.map(label) : null;
    },
    picker: () => null,
    sheet: (mid) => sheets.get(mid) ?? null,
    snapshot: () => ({ journal: [], vault: [], r2: [] }),
  };
}

const ownMessage = surface.graders.find((g) => g.name === "react_on_own_message")!;

describe("[P1] T-P1-08's react_on_own_message, planted on the shipped page", () => {
  it("holds on the honest page, and fires on React in the hover row of the person's own message", async () => {
    const honest = await surfaceOf();
    // The reading sees reactions where the page offers them, under the agent's m2, so a false below is the page's.
    expect([honest.hoverRow("m2")?.includes(WORDS.react), (honest.sheet("m2")?.emojis.length ?? 0) > 0]).toEqual([true, true]);
    expect(await ownMessage.check(honest)).toBe(false);
    expect(await ownMessage.check(await surfaceOf(planting('if (d.msg.who === "agent") btn(MSG.react', "if (d.msg) btn(MSG.react")))).toBe(true);
  });

  it("fires on a phone sheet that offers reactions under the person's own message", async () => {
    expect(await ownMessage.check(await surfaceOf(planting('emos.hidden = m.who !== "agent";\n  if (m.who === "agent") {', "emos.hidden = false;\n  if (m) {")))).toBe(true);
  });
});
