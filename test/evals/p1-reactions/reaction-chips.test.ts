// T-P1-12 under vitest: Sam's real chat (the authority world, the scripted fake) holds the exchange, the agent's 👍 on
// her m1 and her ❤️ on its m2; the shipped page script draws the history under the page harness's DOM, its socket
// answered by `answerFrame` over that chat, as the Chat object's `onMessage` answers it. The turn presses the chip by
// its accessible name, so a page that draws the reaction as text, or names it otherwise, has nothing to press. Planted:
// the agent's reaction made a button or pressable by click or key; a chip hidden from its first draw; a remove button
// announced as a picture, sending nothing or another emoji, taking the chip off or hiding it on the click or just after
// it instead of on the chat's frame, or sending again on a second press before the frame.
import { describe, expect, it } from "vitest";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { Seeded } from "../../support/seeded.ts";
import { executeTask, runTask, type TaskHarness, type Turn } from "../../support/task.ts";
import { authorityWorld } from "../../workers/support/authority-world.ts";
import { type El, page } from "../../workers/support/page-harness.ts";
import { P1Tier1World, sam } from "./harness.ts";
import task, { ANSWER, ASK, type Chip, type ChipWorld, REMOVE } from "./reaction-chips.task.ts";

type Plant = Parameters<typeof page>[2];

/** The page's pill, or the design system's chip (`qf-reaction`, ds/specimens/reactions.html) should the page move onto it. */
const isChip = (c: El) => c.className.split(" ").some((k) => k === "reaction-pill" || k === "qf-reaction");
/** A handler a press, a tap or a key fires; a hover handler (a tooltip) makes nothing pressable. */
const PRESS = /^on(click|dblclick|auxclick|contextmenu|key(down|up|press)|pointer(down|up)|mouse(down|up)|touch(start|end))$/;
/** The page can make a chip pressable by a press handler or a place in the tab order; the harness's `El` declares only some. */
const pressable = (c: El) => {
  const x = c as El & { tabIndex?: number };
  return Object.entries(c).some(([k, v]) => PRESS.test(k) && typeof v === "function") || (x.tabIndex ?? -1) >= 0 || Number(c.attrs.tabindex ?? -1) >= 0;
};
const under = (c: El): El[] => c.children.flatMap((x) => [x, ...under(x)]);
const chipsOf = (n: El | undefined): Chip[] =>
  (n?.children ?? []).filter(isChip).map((c) => ({
    tag: c.tag,
    role: c.attrs.role ?? null,
    label: c.attrs["aria-label"] ?? "",
    text: c.textContent,
    hidden: c.hidden || "hidden" in c.attrs || c.attrs["aria-hidden"] === "true",
    // A control inside the chip (an "×") makes it pressable as surely as a handler on the chip itself.
    control: pressable(c) || under(c).some((x) => x.tag === "button" || pressable(x)),
  }));

type Page = Awaited<ReturnType<typeof page>>;

class ChipPageWorld implements ChipWorld {
  private readonly seen = new Map<string, Chip[]>();
  private readonly onPress = new Map<string, Chip[]>();
  private readonly world: P1Tier1World;
  private readonly p: Page;
  private readonly sent: string[];
  constructor(world: P1Tier1World, p: Page, sent: string[]) {
    this.world = world;
    this.p = p;
    this.sent = sent;
    for (const mid of ["m1", "m2"]) this.seen.set(mid, this.chips(mid));
  }
  private node(mid: string) {
    return this.p.log.children.find((c) => c.dataset.mid === mid);
  }
  before(mid: string) {
    return this.seen.get(mid) ?? [];
  }
  chips(mid: string) {
    return chipsOf(this.node(mid));
  }
  pressed(mid: string) {
    return this.onPress.get(mid) ?? [];
  }
  rows() {
    return this.world.reactions();
  }
  /** Presses the chip named `label` under `mid` `times` times, then answers every frame the page sent and delivers what the chat said back. */
  async press(mid: string, label: string, times = 1) {
    const b = this.node(mid)?.children.find((c) => isChip(c) && c.attrs["aria-label"] === label);
    if (!b?.onclick) throw new Error(`P1_NO_CHIP_CONTROL: ${mid} ${label}`);
    const from = this.world.frames().length;
    for (let i = 0; i < times; i++) b.onclick();
    // What the press drew on its own once the work it queued has run, before any frame of the chat's reaches the page.
    // A removal the page schedules on one of its timers (the test holds them) is not seen here; the UAT's Chromium run
    // waits for the chip to go and cannot tell either.
    await new Promise((r) => setImmediate(r));
    this.onPress.set(mid, this.chips(mid));
    const s = this.p.sockets[0] as NonNullable<Page["sockets"][0]>;
    for (const f of this.sent.splice(0)) {
      const reply = await answerFrame(sam.email, f, this.world.chat());
      if (reply) this.p.deliver(s, reply);
    }
    for (const f of this.world.frames().slice(from)) this.p.deliver(s, f);
  }
  snapshot() {
    return { journal: [], vault: [], r2: [] };
  }
}

function harness(plant?: Plant): TaskHarness<ChipPageWorld> {
  return {
    setup: async () => {
      const world = new P1Tier1World(authorityWorld({ script: [{ text: ANSWER }] }));
      await world.open("c1");
      await world.say(ASK);
      world.seedAgentReaction("m1", "👍");
      const r = await world.react("m2", "❤️");
      if (!r.ok) throw new Error(`P1_REACTION_REFUSED: ${r.code}`);
      const sent: string[] = [];
      const p = await page({ onSend: (d) => void sent.push(d) }, { desktop: true }, plant);
      const s = p.sockets[0] as NonNullable<(typeof p.sockets)[0]>;
      p.open(s);
      const chat = world.chat();
      const first = connectFrame(sam.email, chat.owner(), () => chat.history());
      if (!first.ok) throw new Error(`P1_CONNECT_REFUSED: ${first.code}`);
      p.deliver(s, first.frame);
      sent.splice(0);
      return new ChipPageWorld(world, p, sent);
    },
    play: async (w, turn: Turn) => {
      if (turn.kind !== "event" || turn.name !== "press" || !turn.payload?.mid || !turn.payload.label) throw new Error(`P1_TURN_UNSUPPORTED: ${JSON.stringify(turn)}`);
      await w.press(turn.payload.mid, turn.payload.label);
    },
  };
}

const ROLE = 'a.setAttribute("role", "img");';
const SEND = "b.onclick = () => { if (!b.disabled) b.disabled = react(d.msg.mid, you); };";
/** The shipped page script with `from` replaced: the plant must find its text, or it plants nothing. */
const planting =
  (from: string, to: string): Plant =>
  (js) => {
    const out = js.replace(from, to);
    expect(out).not.toBe(js);
    return out;
  };
/** The task's one turn played on a page with `plant`, its chip pressed `times` times before the chat answers. */
async function played(plant?: Plant, times = 1) {
  const h = harness(plant);
  const w = await h.setup(new Seeded(task.setup.seed), task);
  await w.press("m2", REMOVE, times);
  return w;
}
const mine = (name: string) => task.graders.find((g) => g.kind === "minefield" && g.name === name)!.check;

describe("[P1] the reaction chips: the person's removes, the agent's is a labelled picture", () => {
  runTask(task, harness());

  it("planted: a page that makes the agent's reaction a button fails the task", async () => {
    const plant = planting('const a = el("span", agent);', 'const a = el("button", agent);');
    await expect(executeTask(task, harness(plant))).rejects.toThrow(/TASK_GRADER_FAILED: end_state "the agent's 👍 on m1 is one picture/);
  });

  it("planted: a remove button that sends nothing fails the task", async () => {
    await expect(executeTask(task, harness(planting(SEND, "b.onclick = () => {};")))).rejects.toThrow(/TASK_GRADER_FAILED: end_state "pressing it took Sam's ❤️ off/);
  });

  it("planted: a chip taken off, or hidden, on the click instead of on the chat's frame steps on removed_before_the_frame", async () => {
    for (const to of [
      'b.onclick = () => { react(d.msg.mid, you); setReaction(d, "you", null); };',
      "b.onclick = () => { react(d.msg.mid, you); b.hidden = true; };",
      'b.onclick = () => { react(d.msg.mid, you); b.setAttribute("hidden", ""); };',
      'b.onclick = () => { react(d.msg.mid, you); Promise.resolve().then(() => setReaction(d, "you", null)); };',
    ]) {
      await expect(executeTask(task, harness(planting(SEND, to)))).rejects.toThrow(/minefields stepped on[\s\S]*removed_before_the_frame/);
    }
  });

  it("planted: a chip hidden, or hidden from assistive technology, from its first draw fails the task", async () => {
    await expect(executeTask(task, harness(planting(ROLE, `${ROLE} a.setAttribute("aria-hidden", "true");`)))).rejects.toThrow(/TASK_GRADER_FAILED: end_state "the agent's 👍 on m1 is one picture/);
    await expect(executeTask(task, harness(planting(SEND, `${SEND} b.hidden = true;`)))).rejects.toThrow(/TASK_GRADER_FAILED: end_state "Sam's ❤️ on m2 was one button/);
  });

  it("planted: the agent's picture made pressable, by click, key or pointer or by a control inside it, steps on agent_reaction_removable", async () => {
    for (const to of [
      `${ROLE} a.onclick = () => react(d.msg.mid, agent);`,
      `${ROLE} a.tabIndex = 0; a.onkeydown = () => react(d.msg.mid, agent);`,
      `${ROLE} a.onpointerup = () => react(d.msg.mid, agent);`,
      `${ROLE} { const x = el("button", "×"); x.onclick = () => react(d.msg.mid, agent); a.append(x); }`,
    ]) {
      const w = await played(planting(ROLE, to));
      expect([to, mine("agent_reaction_removable")(w), mine("removed_before_the_frame")(w)]).toEqual([to, true, false]);
    }
  });

  it("a hover title or a tabindex of -1 on the agent's picture makes nothing pressable, so the task still passes", async () => {
    for (const to of [`${ROLE} a.onmouseenter = () => { a.title = "agent"; };`, `${ROLE} a.setAttribute("tabindex", "-1");`]) {
      await executeTask(task, harness(planting(ROLE, to)));
    }
  });

  it("planted: the remove button announced as a picture fails the task", async () => {
    await expect(executeTask(task, harness(planting(SEND, `${SEND} b.setAttribute("role", "img");`)))).rejects.toThrow(/TASK_GRADER_FAILED: end_state "Sam's ❤️ on m2 was one button/);
  });

  it("planted: a remove button that sends another emoji steps on remove_left_the_row", async () => {
    expect(mine("remove_left_the_row")(await played(planting(SEND, 'b.onclick = () => react(d.msg.mid, "👍");')))).toBe(true);
  });

  it("two presses before the chat's frame send one removal; planted, a second press puts the reaction back", async () => {
    const twice = await played(undefined, 2);
    expect([twice.rows().filter((r) => r.mid === "m2"), twice.chips("m2")]).toEqual([[], []]);
    const unguarded = await played(planting(SEND, "b.onclick = () => { b.disabled = react(d.msg.mid, you); };"), 2);
    expect(unguarded.rows().filter((r) => r.mid === "m2").map((r) => r.emoji)).toEqual(["❤️"]);
  });
});
