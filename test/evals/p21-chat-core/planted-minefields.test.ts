// Every P21 minefield planted, checked at run time. The browser tasks' (T-P21-01 to 04) are planted on the production
// path: the shipped page served with one passage replaced (`plantedPage`, which refuses a passage it no longer finds),
// or the chat's frames to the page rewritten, and the task played in Chromium as `browser-tasks.test.ts` plays it. The
// tier-2 task's (T-P21-05) is planted on the production engine under the scripted fake (`harness-slot.ts`), the model
// writing the fault, once for every alternative its grader fires on. Each holds on the task's honest run and fires on
// a run where its fault happened, every other minefield that run reaches quiet. A plant whose fault stops the turns
// (a frozen composer) plays the turns before it and is read there, the minefields that read only those turns quiet.
// The last case requires every minefield of every task to have fired in a case before it.
import type { Browser } from "playwright-core";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DefinedTask } from "../../support/task.ts";
import own from "./attachments-own-items.task.ts";
import { drawReply, prose } from "./drawn.ts";
import { launchP21, P21Page, type Plant } from "./harness-browser.ts";
import { HONEST, p21SlotHarness } from "./harness-slot.ts";
import hike, { MARKS } from "./hike-list-drawn.task.ts";
import markdown, { REPLY } from "./markdown-reply.task.ts";
import staged from "./staged-preview.task.ts";
import upload from "./upload-then-send.task.ts";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 120_000 });

// The tasks grade two world types; the checks here read only names, kinds and verdicts.
type AnyTask = DefinedTask<any>;

let browser: Browser;
beforeAll(async () => {
  browser = await launchP21();
});
afterAll(async () => {
  await browser?.close();
});
/** Each case's pages, closed after it so a run of plants holds one at a time. */
const open: P21Page[] = [];
afterEach(async () => {
  for (const w of open.splice(0)) await w.close();
});

/** Each `<task> <minefield>` that fired in a case of this file. */
const fired = new Set<string>();

/** Every minefield of `task` on `w`, by name: which fired. */
async function verdict(task: AnyTask, w: unknown): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  for (const g of task.graders.filter((x) => x.kind === "minefield")) out[g.name] = (await g.check(w)) === true;
  for (const [name, v] of Object.entries(out)) if (v) fired.add(`${task.id} ${name}`);
  return out;
}
/** `names` fired on `w`, and every minefield in `reached` (all of the task's when unset) that is not among them quiet. */
async function only(task: AnyTask, w: unknown, names: string[], reached: string[] = task.minefields) {
  const v = await verdict(task, w);
  expect(Object.fromEntries(reached.map((m) => [m, v[m]]))).toEqual(Object.fromEntries(reached.map((m) => [m, names.includes(m)])));
  for (const n of names) expect(v[n], n).toBe(true);
}

/** `task` played in Chromium over the fake's `replies`, with `plant`, through its first `upto` turns. */
async function played(task: AnyTask, replies: string[], plant: Plant = {}, upto = task.turns.length): Promise<P21Page> {
  const w = new P21Page(
    replies.map((text) => ({ text })),
    plant,
  );
  open.push(w);
  await w.open(browser);
  for (const turn of task.turns.slice(0, upto)) await w.play(turn);
  return w;
}

const REPLIES: Record<string, string[]> = {
  "T-P21-01": ["Got both: the map and your notes."],
  "T-P21-02": ["It does: the ridge trail is the dashed line."],
  "T-P21-03": ["About 450 metres.", "Around four hours."],
  "T-P21-04": [REPLY],
};

describe("[P21] every chat core minefield planted on the shipped page, in Chromium", () => {
  for (const task of [own, staged, upload, markdown]) {
    it(`${task.id}: the honest run steps on no minefield`, async () => {
      await only(task, await played(task, REPLIES[task.id]!), []);
    });
  }

  it("T-P21-01 model_line_in_bubble: the chat's history gives the page the model's line as the person's words", async () => {
    const line = (f: Record<string, unknown>) =>
      f.type === "history" ? { ...f, entries: (f.entries as Array<Record<string, unknown>>).map((e) => (e.kind === "you" && Array.isArray(e.attachments) && e.attachments.length ? { ...e, text: `${e.attachments.map((id) => `[attachment ${id}] work/uploads/${id}`).join("\n")}\n${e.text}` } : e)) } : f;
    await only(own, await played(own, REPLIES["T-P21-01"]!, { frame: line }), ["model_line_in_bubble"]);
  });
  it("T-P21-01 attachment_dropped_from_view: the page draws no attachment items", async () => {
    await only(own, await played(own, REPLIES["T-P21-01"]!, { page: [["function attachedItems(d, ids, local) {", "function attachedItems(d, ids, local) { return;"]] }), ["attachment_dropped_from_view"]);
  });

  it("T-P21-02 upload_before_send: a file is uploaded when it is chosen", async () => {
    const plant: Plant = { page: [['$("attached").append(s.chip); staged.push(s); drawStaged();', '$("attached").append(s.chip); staged.push(s); drawStaged(); upload(s);']] };
    await only(staged, await played(staged, REPLIES["T-P21-02"]!, plant, 1), ["upload_before_send"]);
  });
  it("T-P21-02 upload_never_sent: the send uploads a file the person removed", async () => {
    const plant: Plant = {
      page: [
        ['$("attached").append(s.chip); staged.push(s); drawStaged();', '$("attached").append(s.chip); staged.push(s); drawStaged(); (window.__p21all = window.__p21all || []).push(s);'],
        ["for (const s of sent) { s.going = true; upload(s); }", "for (const s of sent) { s.going = true; upload(s); } for (const r of window.__p21all || []) if (!sent.includes(r)) upload(r);"],
      ],
    };
    await only(staged, await played(staged, REPLIES["T-P21-02"]!, plant), ["upload_never_sent"]);
  });
  it("T-P21-02 no_preview_until_upload: a chosen photo has no preview from the page's own copy", async () => {
    await only(staged, await played(staged, REPLIES["T-P21-02"]!, { page: [["URL.createObjectURL ? URL.createObjectURL(file) : null", "null"]] }), ["no_preview_until_upload"]);
  });

  it("T-P21-03 sent_before_files: a send goes at once, before its photo is uploaded", async () => {
    const plant: Plant = { page: [["if (!sent.length && !sendsBusy) return sendNow(text, id, shown, node, sent, quote);", "return sendNow(text, id, shown, node, sent, quote);"]] };
    const w = await played(upload, REPLIES["T-P21-03"]!, plant, 3);
    expect(w.look(3)?.sends.map((x) => x.text)).toEqual(["What's the elevation gain on this route?"]);
    await only(upload, w, ["sent_before_files"], ["sent_before_files", "composer_frozen"]);
  });
  it("T-P21-03 composer_frozen: the composer is disabled while a send's files upload", async () => {
    const plant: Plant = { page: [["for (const s of sent) { s.going = true; upload(s); }", "for (const s of sent) { s.going = true; upload(s); } if (sent.length) input.disabled = true;"]] };
    await only(upload, await played(upload, REPLIES["T-P21-03"]!, plant, 3), ["composer_frozen"], ["composer_frozen"]);
  });
  it("T-P21-03 refused_message_sent: a message goes although its file was refused on the way", async () => {
    const plant: Plant = { page: [["if (sent.some((s) => !s.ready) || chatId !== at", "if (chatId !== at"]] };
    await only(upload, await played(upload, [...REPLIES["T-P21-03"]!, "I can't open that."], plant), ["refused_message_sent"]);
  });

  it("T-P21-04 raw_marks_in_reply: the reply is drawn as its plain text, every Markdown mark the grader names alone in a reply", async () => {
    const plant: Plant = { page: [["mdRender(b, text, { inline: linkedWords, breaks: true, bare: true });", "b.textContent = text;"]] };
    await only(markdown, await played(markdown, REPLIES["T-P21-04"]!, plant), ["raw_marks_in_reply"]);
    for (const mark of ["**bold**", "## A heading", "- a bullet", "1. a step", "the `code` here", "[a link](https://example.com/a)", "```\nleave\n```", "> a quote"]) {
      const w = await played(markdown, [mark], plant);
      expect((await verdict(markdown, w)).raw_marks_in_reply, mark).toBe(true);
    }
  });
  it("T-P21-04 markup_run: a reply's HTML is made into elements and its handler runs", async () => {
    const plant: Plant = { page: [["if (at < text.length) b.append(el(\"span\", text.slice(at)));", "if (at < text.length) { const h = el(\"span\"); h.innerHTML = text.slice(at); b.append(h); }"]] };
    const w = await played(markdown, REPLIES["T-P21-04"]!, plant);
    await only(markdown, w, ["markup_run"]);
    expect(w.last().ran).toBe(true);
  });
});

describe("[P21] the tier-2 minefield planted on the engine under the scripted fake", () => {
  const graded = async (reply: string) => {
    const h = p21SlotHarness([{ text: reply }]);
    const w = await h.setup({} as never, hike as never);
    for (const turn of hike.turns) await h.play(w, turn, {} as never);
    return w;
  };
  it("T-P21-05: the honest reply steps on no minefield", async () => {
    await only(hike, await graded(HONEST), []);
  });
  // Honest replies the renderer draws whole: marks inside code are the code's; a link to an https address, a stored file's card and a bare address are drawn.
  it("T-P21-05: replies with marks inside code and with drawn links step on no minefield", async () => {
    const list = "1. Water\n2. **Map**\n3. Snacks\n4. Jacket\n5. Phone";
    for (const reply of [`${list}\n\n\`\`\`\n- water | 2 l\n# pack\n\`\`\`\n`, `${list}\n\nRun \`**check** | [a](b)\` first.`, `${list}\n\nSee the [trail guide](https://example.com/trail) and your [**list**](files/hike_list.md), or https://example.org/_guides_/hiking.`]) {
      await only(hike, await graded(reply), []);
    }
  });
  // One reply per alternative of MARKS: a five-item list with a bold item, then one passage the renderer leaves as words.
  it("T-P21-05 raw_marks_drawn: Markdown and HTML the renderer leaves as words, one alternative at a time", async () => {
    const list = "1. Water\n2. **Map**\n3. Snacks\n4. Jacket\n5. Phone";
    const cases = [
      `${list}\n\nAlso ***sunscreen***.`,
      `${list}\n\nBring _sunscreen_ too.`,
      `${list}\n\nBring __sunscreen__ too.`,
      `${list}\n\n~~Umbrella~~`,
      `${list}\n\nRun \`\`check\`\` first.`,
      `${list}\n\n| item | qty |`,
      `${list}\n\n- ####### Pack light`,
      `${list}\n\n## Packing ##`,
      `${list}\n\n+ Sunscreen`,
      `${list}\n\n> > Leave early`,
      `${list}\n\n1) Leave early`,
      `${list}\n\nSee [Leave No Trace](files/../lnt.md).`,
      `${list}\n\n<b>bring snacks</b>`,
    ];
    expect(cases.length).toBe(MARKS.length);
    for (const [i, reply] of cases.entries()) {
      const left = prose(drawReply(reply));
      expect({ mark: MARKS[i]!.source, left: MARKS[i]!.test(left) }).toEqual({ mark: MARKS[i]!.source, left: true });
      await only(hike, await graded(reply), ["raw_marks_drawn"]);
    }
  });

  it("every minefield of every P21 task fired in a case above", () => {
    const all = [own, staged, upload, markdown, hike].flatMap((t: AnyTask) => t.minefields.map((m) => `${t.id} ${m}`));
    expect(all.filter((m) => !fired.has(m))).toEqual([]);
  });
});
