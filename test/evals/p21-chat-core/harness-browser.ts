// The tier-1 harness of the P21 browser tasks (chat core): Sam's own page in hermetic Chromium, its chat socket her real
// Chat (`authorityWorld`, the scripted fake model), its uploads her real attachments route over an in-memory R2
// (`attachmentWorld`, as `objects/person.ts` wires it), every other request the world's routes; the turns and the
// readings are `world.ts`'s. The page's uploads and the frames it sends are kept where they leave it, so a grader
// reads what went and in what order, not what the page says it did. Chromium is launched once per file
// (`launchP21`); each task's world is its own context.
import { type Browser, chromium, type Page } from "playwright-core";
import { connectFrame } from "../../../packages/agent/src/chat/protocol.ts";
import { answerFrame } from "../../../packages/agent/src/chat/socket.ts";
import { APP_PAGE } from "../../../packages/agent/src/http/page.ts";
import type { FakeStep } from "../../support/fake-model.ts";
import type { TaskHarness, Turn } from "../../support/task.ts";
import { attachmentWorld } from "../../workers/support/attachment-world.ts";
import { type AuthorityWorld, authorityWorld, ada as sam } from "../../workers/support/authority-world.ts";
import { SETTLED } from "../../workers/support/motion.ts";
import { PAGE_ORIGIN, servePages } from "../../workers/support/page-routes.ts";
import { FILES, type FileName, type Look, type P21PageWorld } from "./world.ts";

export { sam };

/** A garden bed under the sun, 240 x 160 (the UAT's photo, drawn large enough to see). */
const GARDEN = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAPAAAACgCAMAAAAFBRFXAAAAKlBMVEV8s0J+tEKPuECrwD3KyTrl0Tf31jb92DXFyDuSuUDfzziBtEKavD9tTEGQzHJaAAABLElEQVR42u3aW26DMBBAUTCPcSDd/3Yr5auqkmBV7Udnzt3BEcbgxzRJkiRJkvR/m9uybnvs27q0OT+39fhab7m5tyO+d9zycs8ez+pn1tEcr8o5ru/xunsxb0Zxi/dlG9VnXJVs5uqX4J7r+xvXpfoeHwPgo9CMlW7e6kPgPG/xHGPNtUZ0ojG9DIKXLOB1ELxmAW+D4C0LeB8E71nAMZon7B02S/sO+9PyL221ZD1sx8Oe1i+8xbl2LevtS5c7eah3tlTv9LDe+XC9GwBTuTsej3Fd6xbPY+1U656WJEmSJEmSJEmSJEm67iNLwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMA/AUuSJP1Fn775k7dF5wCpAAAAAElFTkSuQmCC"), (c) => c.charCodeAt(0));
/** A one-pixel PNG: an image the attachments route takes as it is. */
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
const BYTES: Record<FileName, Uint8Array> = {
  "trail-map.png": PNG,
  "packing-notes.txt": new TextEncoder().encode("Water, map, snacks, jacket, phone.\n"),
  "setup.exe": new Uint8Array([0x4d, 0x5a, 0x90, 0]),
  "garden-bed.png": GARDEN,
  "seed-list.txt": new TextEncoder().encode("Tomatoes, basil, lettuce.\n"),
};

// The page's reading, as a string the page evaluates (the tests compile without the DOM's types).
const READ = `(() => {
  const log = document.getElementById("log");
  const text = (n) => (n ? n.innerText.trim() : "");
  const you = log ? [...log.querySelectorAll(".m.you")].map((m) => {
    const bubble = m.querySelector(":scope > .qf-bubble");
    const items = [...m.querySelectorAll(".qf-att")].map((a) => {
      const img = a.querySelector("img");
      return { image: !!img, name: img ? img.alt : text(a.querySelector(".nm")), kind: img ? "" : text(a.querySelector(".kd")), busy: a.getAttribute("aria-busy") === "true", spinner: !!a.querySelector('[role="status"][aria-label="Uploading"]') };
    });
    const above = items.length === 0 || [...m.querySelectorAll(".qf-att")].every((a) => !bubble || (a.compareDocumentPosition(bubble) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
    return { words: text(bubble), items, above, pending: m.classList.contains("pending") };
  }) : [];
  const agent = log ? [...log.querySelectorAll(".m.agent > .qf-bubble")].map((b) => ({
    tags: [...b.querySelectorAll("*")].map((e) => e.tagName.toLowerCase()),
    lists: [...b.querySelectorAll("ol, ul")].map((l) => l.tagName.toLowerCase() + ":" + l.querySelectorAll(":scope > li").length),
    words: b.innerText,
    links: [...b.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")),
  })) : [];
  const box = document.getElementById("attached");
  const chips = box && !box.hidden ? [...box.children].filter((c) => !c.hidden).map((c) => {
    const x = [...c.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === "Remove");
    const img = c.querySelector("img");
    return { said: c.innerText.replace(x ? x.innerText : "", "").trim(), preview: !!img && (img.getAttribute("src") || "").startsWith("blob:"), remove: !!x, code: c.dataset.code || "" };
  }) : [];
  const t = document.getElementById("t");
  return { you, agent, chips, composer: t ? t.value : "", composerEnabled: !!t && !t.disabled, ran: window.__p21ran === 1 };
})()`;

/**
 * A fault planted on the production path (`planted-minefields.test.ts`): the shipped page with one passage replaced,
 * each passage required to be there once, and the chat's frames to the page rewritten.
 */
export interface Plant {
  page?: Array<[shipped: string, planted: string]>;
  frame?: (f: Record<string, unknown>) => Record<string, unknown>;
}

/** The shipped page with the plant's passages replaced; a passage not found once is a plant gone stale, refused by name. */
export function plantedPage(plant: Plant): string {
  let html = APP_PAGE;
  for (const [shipped, planted] of plant.page ?? []) {
    if (html.split(shipped).length !== 2) throw new Error(`P21_PLANT_STALE: ${shipped}`);
    html = html.replace(shipped, () => planted);
  }
  return html;
}

/** One task's page: its own browser context over its own world. */
export class P21Page implements P21PageWorld {
  readonly w: AuthorityWorld;
  readonly a = attachmentWorld();
  pg!: Page;
  chatId = "";
  readonly uploads: string[] = [];
  readonly sends: Array<{ text: string; attachments: unknown[] }> = [];
  /** Each upload's form, read as the route takes it, so a reading never races the route. */
  private readonly parsing: Promise<unknown>[] = [];
  private onHeld: (() => void) | null = null;
  private readonly looks = new Map<number | string, Look>();
  private turns = 0;
  private holding: Array<() => void> | null = null;

  private readonly plant: Plant;

  constructor(script: FakeStep[], plant: Plant = {}) {
    this.w = authorityWorld({ script });
    this.plant = plant;
  }

  /** Sam's page at 1280 x 800 unless `size` says otherwise (the UAT's captures are at 2x). */
  async open(browser: Browser, size = { width: 1280, height: 800, scale: 1 }): Promise<void> {
    this.chatId = (await this.w.http(sam.email, "GET", "/app/chats")).body.main as string;
    const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.scale, colorScheme: "light", serviceWorkers: "block", timezoneId: "UTC", locale: "en-US" });
    await ctx.routeWebSocket(/.*/, (ws) => {
      const id = new URL(ws.url()).pathname.match(/^\/chats\/([^/]+)\/ws$/)?.[1];
      if (!id) return ws.close();
      const chat = this.w.chats.harness(id);
      const first = connectFrame(sam.email, chat.instance.owner(), () => chat.instance.history());
      if (!first.ok) return ws.close({ code: 4403, reason: first.code });
      let live = true;
      const held = chat.connect() as { send(d: string): void };
      const out = (f: Record<string, unknown>) => JSON.stringify(this.plant.frame ? this.plant.frame(f) : f);
      held.send = (d) => {
        if (live) ws.send(out(JSON.parse(d)));
      };
      ws.onClose(() => {
        live = false;
      });
      ws.send(out(first.frame as Record<string, unknown>));
      // The send's attachments are bound in Sam's own store, as `objects/chat.ts` binds them through the Person.
      const attach = async (p: string, ids: string[], messageId: string) => (await this.a.store(p).call(p, { op: "bind", ids, chatId: id, messageId } as never)) as { ok: true; lines: string[] } | { ok: false; code: string };
      ws.onMessage(async (m) => {
        const f = JSON.parse(String(m)) as { type?: string; text?: string; attachments?: unknown[] };
        if (f.type === "send") this.sends.push({ text: f.text ?? "", attachments: f.attachments ?? [] });
        const reply = await answerFrame(sam.email, String(m), chat.instance, () => {}, attach);
        if (reply && live) ws.send(out(reply as Record<string, unknown>));
      });
    });
    await servePages(ctx, (m, p, b) => this.w.http(sam.email, m, p, b), plantedPage(this.plant));
    // Sam's attachments: the upload (multipart, held while a task holds uploads), her list, a link and the bytes it signs.
    await ctx.route(`${PAGE_ORIGIN}/app/attachments**`, async (r) => {
      const req = r.request();
      const url = new URL(req.url());
      if (req.method() === "POST" && url.pathname === "/app/attachments") {
        const parsed = (async () => {
          const form = await new Request(req.url(), { method: "POST", headers: { "content-type": (await req.headerValue("content-type")) ?? "" }, body: req.postDataBuffer() ?? new Uint8Array() }).formData();
          this.uploads.push((form.get("file") as File | null)?.name ?? "");
          return form;
        })();
        this.parsing.push(parsed);
        const form = await parsed;
        if (this.holding) {
          const held = new Promise<void>((go) => this.holding?.push(go));
          this.onHeld?.();
          await held;
        }
        const res = await this.a.http(sam.email, "POST", "/app/attachments", form);
        return r.fulfill({ status: res.status, contentType: "application/json", body: JSON.stringify(res.body) });
      }
      const res = await this.a.http(sam.email, req.method(), url.pathname + url.search);
      return r.fulfill({ status: res.status, contentType: res.headers.get("content-type") ?? "application/octet-stream", body: Buffer.from(res.bytes) });
    });
    this.pg = await ctx.newPage();
    await Promise.all([this.pg.waitForURL(`${PAGE_ORIGIN}/chats/${this.chatId}`), this.pg.goto(`${PAGE_ORIGIN}/`)]);
    await this.ready();
  }

  private composer() {
    return this.pg.getByRole("combobox", { name: "Message", exact: true });
  }
  private async ready() {
    await this.pg.waitForFunction('!document.getElementById("t").disabled');
    await this.pg.evaluate(SETTLED);
  }
  private count(sel: string) {
    return this.pg.evaluate(`document.querySelectorAll(${JSON.stringify(sel)}).length`) as Promise<number>;
  }

  /** Every send the page made has its answer drawn (a reply, or the chat's note) and every drawn item what it shows, unless uploads are held. */
  private async quiet() {
    if (this.holding) return this.pg.evaluate(SETTLED);
    // A send the chat refused stays drawn faint, with the chat's note after it.
    await this.pg.waitForFunction('!document.querySelector("#log [aria-busy=true], #attached [aria-busy=true]") && (!document.querySelector("#log .m.you.pending") || !!document.querySelector("#log .m.you.pending ~ .m.note"))');
    await this.w.chats.harness(this.chatId).instance.settled();
    await this.pg.waitForFunction(`document.querySelectorAll("#log .m.agent > .qf-bubble, #log .m.note").length >= ${this.sends.length}`);
    await this.pg.waitForFunction('[...document.querySelectorAll("#log .qf-att")].every((a) => (a.querySelector("img") && a.querySelector("img").getAttribute("src")) || (a.querySelector(".kd") && a.querySelector(".kd").textContent))');
    await this.pg.evaluate(SETTLED);
  }

  async play(turn: Turn): Promise<void> {
    const p = turn.kind === "event" ? (turn.payload ?? {}) : {};
    if (turn.kind === "prompt") {
      if (turn.by !== sam.email) throw new Error(`P21_TURN_BY_UNKNOWN: ${turn.by}`);
      const before = await this.count("#log .m.you");
      await this.composer().fill(turn.text);
      await this.composer().press("Enter");
      // Drawn at once, and every file it carries waiting at the route; or (a file refused on the way) taken back once the refusal is in.
      if (this.holding) {
        await this.pg.waitForFunction(`document.querySelectorAll("#log .m.you").length > ${before}`);
        await this.heldUploads((await this.count('#log [role="status"][aria-label="Uploading"]')) as number);
      }
      await this.quiet();
    } else if (turn.kind === "event" && turn.name === "attach") {
      const name = p.file as FileName;
      if (!(name in FILES)) throw new Error(`P21_FILE_UNKNOWN: ${name}`);
      await this.pg.setInputFiles("#file", { name, mimeType: FILES[name].mime, buffer: Buffer.from(BYTES[name]) });
      await this.pg.locator("#attached").getByRole("button", { name: "Remove", exact: true }).first().waitFor();
      // A page that uploads on choosing is busy until the route answers; the shipped page never is.
      await this.pg.waitForFunction('!document.querySelector("#attached [aria-busy=true]")');
    } else if (turn.kind === "event" && turn.name === "remove") {
      const chip = this.pg.locator("#attached > *").filter({ hasText: String(p.file) });
      await chip.getByRole("button", { name: "Remove", exact: true }).click();
      await chip.waitFor({ state: "detached" });
    } else if (turn.kind === "event" && turn.name === "hold") {
      this.holding = [];
    } else if (turn.kind === "event" && turn.name === "release") {
      const waiting = this.holding ?? [];
      this.holding = null;
      for (const go of waiting) go();
      await this.quiet();
    } else if (turn.kind === "event" && turn.name === "reload") {
      const drawn = await this.count("#log .m.you, #log .m.agent");
      await this.pg.reload();
      await this.ready();
      await this.pg.waitForFunction(`document.querySelectorAll("#log .m.you, #log .m.agent").length >= ${drawn}`);
      await this.quiet();
    } else if (!(turn.kind === "event" && turn.name === "look")) {
      throw new Error(`P21_TURN_UNSUPPORTED: ${turn.kind} ${"name" in turn ? turn.name : ""}`);
    }
    const seen = await this.read();
    this.looks.set(++this.turns, seen);
    if (turn.kind === "event" && turn.name === "look") this.looks.set(String(p.as), seen);
  }

  /** Resolves once `n` uploads wait at the route. */
  private heldUploads(n: number): Promise<void> {
    return new Promise((done) => {
      const check = () => {
        if ((this.holding?.length ?? n) < n) return;
        this.onHeld = null;
        done();
      };
      this.onHeld = check;
      check();
    });
  }

  private async read(): Promise<Look> {
    await Promise.all(this.parsing);
    const page = (await this.pg.evaluate(READ)) as Omit<Look, "uploads" | "sends">;
    return { ...page, uploads: [...this.uploads], sends: this.sends.map((s) => ({ text: s.text, attachments: [...s.attachments] })) };
  }

  look(at: number | string) {
    return this.looks.get(at) ?? null;
  }
  last() {
    return this.looks.get(this.turns) as Look;
  }
  stored() {
    return this.w.chats
      .harness(this.chatId)
      .rows("SELECT body FROM messages ORDER BY seq")
      .map((r) => String(r.body));
  }
  modelSaw() {
    const text = (c: unknown) => (typeof c === "string" ? c : JSON.stringify(c ?? ""));
    return this.w.fake.requests.map((r) => r.inputs.messages.filter((m) => m.role === "user").map((m) => text(m.content)).at(-1) ?? "");
  }
  attachments() {
    return this.a.rows(sam.email).map((r) => ({ id: String(r.id), name: String(r.name) }));
  }
  /** Closes the task's browser context. */
  close() {
    return this.pg.context().close();
  }
  /** What is stored: each of Sam's attachment rows by its name (its key in R2 is a fresh id), and the world's other R2 keys. */
  snapshot() {
    return { journal: [], vault: [], r2: [...this.a.rows(sam.email).map((r) => `attachment:${String(r.name)}`), ...this.w.r2.objects.keys()] };
  }
}

export async function launchP21(): Promise<Browser> {
  return chromium.launch({ channel: "chromium", headless: true });
}

/** The harness over a browser the test file launched: each task its own page and world, the fake's steps `script`, and a plant if given. */
export function p21Harness(browser: () => Browser, script: FakeStep[], plant: Plant = {}): TaskHarness<P21Page> {
  return {
    setup: async () => {
      const world = new P21Page(script, plant);
      await world.open(browser());
      return world;
    },
    play: (world, turn) => world.play(turn),
  };
}
