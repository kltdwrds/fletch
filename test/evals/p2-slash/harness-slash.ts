// The tier-1 harness of the slash-command tasks (G-02, T-P2-16 to T-P2-22): P2's world (Sam's real `ChatEngine`, her
// real `Person`, the scripted fake model) with the shipped page script drawn over her main chat. The page's socket is
// the chat's: each frame it sends is answered by `answerFrame` over the engine, and every frame the engine broadcasts
// is relayed to it in order. Its requests to the routes the commands use (`/app/usage`, the chat's clear, status and
// compact) go through the agent script's real `route` as Sam; anything else gets the page harness's fixed answers.
// Turns, beside a `prompt` (Sam types in the composer and sends):
//   - `type` (`text`): the composer's value set and its input event fired; `key` (`key`): a key down in the composer;
//     `enter`: the form submitted; `click` (`option`): the option with that label clicked; `command` (`text`): typed,
//     then Enter.
//   - `hold` (`text`): Sam sends, and the turn waits at the script's checkpoint `held`; `release` lets it go.
//   - `scroll` (`px`): the thread scrolled up; `down`: the page's socket drops; `reload`: the chat evicted and its
//     history drawn again; `panel`: the panel left on Upcoming and closed; `look`: nothing, a reading.
// Each turn is read into `seen()` under its payload's `as`, else its name.
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { authorityWorld } from "../../workers/support/authority-world.ts";
import { page } from "../../workers/support/page-harness.ts";
import { P2Tier1World, type Page, sam, settledReads } from "../p2-loop/harness.ts";
import type { Menu, Shown, SlashSeen, SlashWorld } from "./slash-world.ts";
import type { Frame } from "../p2-loop/world.ts";

type Node = Page["log"];
const PAGE_CHAT = "chat-ada";
const ROUTED = /^\/app\/usage$|^\/app\/chats\/chat-ada\/(clear|status)$|^\/chats\/chat-ada\/compact$/;

export class SlashTier1World extends P2Tier1World implements SlashWorld {
  p!: Page;
  chatId = "";
  desktop = false;
  private relayed = 0;
  private readonly inflight = new Set<Promise<unknown>>();
  private held: Promise<unknown> | null = null;
  private holdNext = false;
  private readonly observed: SlashSeen[] = [];
  private readonly routeCalls: string[] = [];

  /** Draws the page over c1 and lets its first reads settle; `plant` rewrites the shipped script. */
  async boot(o: { desktop?: boolean; plant?: (js: string) => string }): Promise<void> {
    this.chatId = (await this.w.http(sam.email, "GET", "/app/chats")).body.main as string;
    this.desktop = !!o.desktop;
    this.relayed = this.frames("c1").length;
    this.p = await page(
      {
        onSend: (d) => {
          const answered = answerFrame(sam.email, d, this.chat("c1")).then((r) => {
            if (r) this.p.deliver(this.socket(), r);
          });
          if (this.holdNext) {
            this.holdNext = false;
            this.held = answered;
          } else this.track(answered);
        },
        fetch: async (path, init) => {
          if (!ROUTED.test(path)) return null;
          const method = init?.method ?? "GET";
          this.routeCalls.push(`${method} ${path.replace(PAGE_CHAT, "<chat>")}`);
          const r = this.track(this.w.http(sam.email, method, path.replace(PAGE_CHAT, this.chatId), init?.body ? JSON.parse(init.body) : undefined));
          const a = await r;
          return new Response(JSON.stringify(a.body), { status: a.status, headers: { "content-type": "application/json" } });
        },
      },
      o.desktop ? { desktop: true } : {},
      o.plant,
    );
    this.p.open(this.socket());
    this.p.deliver(this.socket(), { type: "history", ...this.chat("c1").history() });
    await this.flush();
  }

  private socket() {
    return this.p.sockets[0] as NonNullable<Page["sockets"][0]>;
  }
  private track<T>(p: Promise<T>): Promise<T> {
    this.inflight.add(p);
    void p.finally(() => this.inflight.delete(p));
    return p;
  }
  /** Gives the page every frame the engine broadcast since the last relay. */
  private relay() {
    const all = this.frames("c1");
    for (const f of all.slice(this.relayed)) this.p.deliver(this.socket(), f);
    this.relayed = all.length;
  }
  /** Lets every request and turn the page started run out, relaying frames as they come. */
  async flush() {
    for (let i = 0; i < 4; i++) {
      while (this.inflight.size) await Promise.all([...this.inflight]);
      await settledReads();
      this.relay();
      await this.chat("c1").settled();
      await settledReads();
      this.relay();
    }
  }

  private input() {
    return this.p.byId("t") as Node & { onkeydown?: (e: unknown) => void };
  }
  async play(turn: Turn): Promise<void> {
    const payload = turn.kind === "event" ? (turn.payload ?? {}) : {};
    const as = payload.as ?? (turn.kind === "event" ? turn.name : "prompt");
    if (turn.kind === "prompt") {
      if (turn.by !== sam.email) throw new Error(`SLASH_TURN_BY_UNKNOWN: ${turn.by}`);
      this.starts.push(this.w.fake.requests.length);
      await this.p.type(turn.text);
      await this.flush();
    } else if (turn.kind === "event") {
      const t = this.input();
      switch (turn.name) {
        case "type":
          t.value = payload.text ?? "";
          t.oninput?.();
          break;
        case "key":
          t.onkeydown?.({ key: payload.key, preventDefault() {} });
          break;
        case "enter":
          await this.p.byId("f").onsubmit?.({ preventDefault() {} });
          await this.flush();
          break;
        case "click": {
          const o = this.p.byId("slash").children.find((c) => c.children[0]?.textContent === payload.option);
          if (!o) throw new Error(`SLASH_NO_OPTION: ${payload.option}`);
          o.onclick?.();
          await this.flush();
          break;
        }
        case "command":
          t.value = payload.text ?? "";
          t.oninput?.();
          await this.p.byId("f").onsubmit?.({ preventDefault() {} });
          await this.flush();
          break;
        case "hold": {
          this.starts.push(this.w.fake.requests.length);
          this.holdNext = true;
          await this.p.type(payload.text ?? "");
          await this.w.fake.reached("held");
          await settledReads();
          this.relay();
          break;
        }
        case "release":
          // A stop that cut the held call left nothing waiting: then there is nothing to release.
          try {
            this.w.fake.release("held");
          } catch (e) {
            if (!String(e).includes("FAKE_NO_WAITER")) throw e;
          }
          await this.held;
          this.held = null;
          await this.flush();
          break;
        case "scroll":
          (this.p.byId("chat-scroll") as Node & { scrollTop?: number }).scrollTop = -Number(payload.px ?? 0);
          break;
        case "down":
          this.socket().readyState = 3;
          this.socket().onclose?.({ code: 1006 });
          break;
        case "reload":
          this.harness("c1").evict();
          this.p.deliver(this.socket(), { type: "history", ...this.chat("c1").history() });
          await this.flush();
          break;
        case "panel":
          // Sam leaves the panel on another tab and closes it, so /activity has something to do.
          this.p.byId("panel-tab-upcoming").onclick?.();
          if (this.desktop) this.p.byId("close-sheet").onclick?.();
          break;
        case "look":
          break;
        default:
          throw new Error(`SLASH_TURN_UNSUPPORTED: ${turn.name}`);
      }
    } else throw new Error(`SLASH_TURN_UNSUPPORTED: ${turn.kind}`);
    this.observed.push({ after: as, menu: this.menu(), thread: this.thread(), sent: this.sent().length, rows: this.rows().length, requests: this.w.fake.requests.length, composer: this.input().value, lines: this.usageLines().length, card: this.card() });
  }

  seen(): SlashSeen[] {
    return [...this.observed];
  }
  menu(): Menu {
    const box = this.p.byId("slash");
    const t = this.input();
    const activeId = t.attrs["aria-activedescendant"];
    const active = box.children.find((c) => c.id === activeId);
    return { open: !box.hidden, expanded: t.attrs["aria-expanded"] ?? "", active: active ? (active.children[0]?.textContent ?? null) : null, options: box.children.map((c) => c.children[0]?.textContent ?? "") };
  }
  thread(): Shown[] {
    return this.p.log.children
      .filter((n) => n.className.startsWith("m "))
      .map((n) => {
        const bubble = (n as Node & { bubble?: Node }).bubble;
        return { kind: n.className.split(" ")[1] ?? "", text: bubble ? bubble.text() : n.textContent || n.text(), code: n.dataset.code ?? "" };
      });
  }
  sent(): Frame[] {
    return this.socket().sent.map((d) => JSON.parse(d) as Frame);
  }
  compactions() {
    return this.store("c1")
      .compactions()
      .map((c) => ({ trigger: c.trigger, status: c.status }));
  }
  usagePref(): boolean {
    return this.w.host(sam.email).sql.exec<{ usage: number }>("SELECT usage FROM chat_preferences WHERE id = 1").toArray()[0]?.usage === 1;
  }
  panel() {
    const tab = ["activity", "approvals", "upcoming", "identity"].find((k) => this.p.byId(`panel-tab-${k}`).attrs["aria-selected"] === "true") ?? null;
    // Pinned beside the chat from 768 px; on a phone the panel's content moves into its dialog, a bottom sheet.
    return { open: this.desktop ? !this.p.byId("panel-pin").hidden : this.p.byId("panel").parent?.id === "panel-dialog", tab };
  }
  scrollTop(): number {
    return Number((this.p.byId("chat-scroll") as Node & { scrollTop?: number }).scrollTop ?? Number.NaN);
  }
  card(): Array<[string, string]> | null {
    const all = (n: Node): Node[] => [n, ...n.children.flatMap(all)];
    const d = this.p.log.children.findLast((n) => n.className === "m status");
    const dl = d ? all(d).find((n) => n.tag === "dl") : undefined;
    if (!dl) return null;
    const out: Array<[string, string]> = [];
    for (let i = 0; i + 1 < dl.children.length; i += 2) out.push([dl.children[i]?.textContent ?? "", dl.children[i + 1]?.textContent ?? ""]);
    return out;
  }
  usageLines(): string[] {
    const all = (n: Node): Node[] => [n, ...n.children.flatMap(all)];
    return all(this.p.log)
      .filter((n) => n.className === "usage-line")
      .map((n) => n.textContent);
  }
  calls(): string[] {
    return [...this.routeCalls];
  }
}

export interface SlashHarnessOptions {
  script: FakeStep[];
  /** Sam's messages said to c1 before the page is drawn, each run to its end. */
  seed?: string[];
  /** An emoji Sam reacts with to the agent's first reply after the seed, before the page is drawn. */
  react?: string;
  desktop?: boolean;
  plant?: (js: string) => string;
}

export function slashHarness(o: SlashHarnessOptions): TaskHarness<SlashTier1World> {
  return {
    setup: async () => {
      const world = new SlashTier1World(authorityWorld({ script: o.script, stores: true }));
      await world.open("c1");
      await world.w.host(sam.email).memory.standingFiles();
      for (const text of o.seed ?? []) await world.say(text);
      if (o.react) {
        const first = world.chat("c1").history().entries.find((e) => e.kind === "agent") as { mid: string } | undefined;
        if (!first || !world.chat("c1").react(sam.email, first.mid, o.react).ok) throw new Error("SLASH_SEED_REACTION");
      }
      await world.boot(o);
      return world;
    },
    play: (world, turn) => world.play(turn),
  };
}
