// The `feed` and `ideas` namespaces (P20): the person's brief and the units written for them, and the ideas proposed
// to them, over one record on the owner's `Person` object (`store.ts`). The rules the clauses grade live in the
// descriptions: read the brief before rewriting it and save it whole, only on the person's ask (B-P20-01); a build has
// started, never "is live", and no time is promised (B-P20-02); change or delete only the unit the person named
// (B-P20-08); no tool dismisses an idea (B-P20-13); sharing an idea is refused by name (B-P20-14). The writes are the
// owner's own record inside the deploy, marked `mutates` and offered on the owner's own turns alone.
import { Type } from "@earendil-works/pi-ai";
import type { Namespace, ToolSpec } from "../tools/registry.ts";
import type { BuildWord, FeedApi, FeedCall, FeedResult, FeedUnit, Idea } from "./store.ts";

const text = (t: string, details: Record<string, unknown> = {}) => ({ content: [{ type: "text" as const, text: t }], details });
const fail = (code: string, reason: string): never => {
  throw new Error(`${code}: ${reason}`);
};

/** One unit's line, as the list gives it. */
export const unitLine = (u: FeedUnit) => `${u.id}: "${u.title}" (${u.category}, ${u.editionDay}${u.loved ? ", loved" : ""})`;
export const unitText = (u: FeedUnit) => [`id: ${u.id}`, `title: ${u.title}`, `kicker: ${u.kicker}`, `category: ${u.category}`, `day: ${u.editionDay}`, `loved: ${u.loved ? "yes" : "no"}`, ...(u.reason ? [`why it was made: ${u.reason}`] : []), `body:\n${u.body}`].join("\n");
export const ideaLine = (i: Idea) => `${i.id}: "${i.title}" (${i.category})`;
export const ideaText = (i: Idea) => [`id: ${i.id}`, `title: ${i.title}`, `category: ${i.category}`, `status: ${i.status}`, `summary: ${i.summary}`, `how it works: ${i.how}`].join("\n");
const BUILD: Record<BuildWord, string> = {
  started: "A new build has started in the background; nothing announces it when it lands. Say it has started, not that it is live, and promise no time.",
  running: "A build is already running, so no second one started; its posts land when it finishes. Say it is on its way, not that it is live.",
  none: "The text is the same as the stored brief, so nothing changed and no build started.",
  off: "The feed's editions are switched off in Settings (Background work), so no build started and none will. Say so, and that the person can switch them back on there.",
  spent: "The feed's model budget for today is spent, so no build started; scheduled editions resume once it renews. Say so, and promise no time.",
};

export function feedNamespaces(api: FeedApi, person: string): Namespace[] {
  const run = async (c: FeedCall): Promise<Exclude<FeedResult, { ok: false }>> => {
    const r = await api.call(c, person, "agent");
    return r.ok ? r : fail(r.code, r.reason);
  };
  const None = Type.Object({});
  const Id = (what: string) => Type.Object({ id: Type.String({ description: `The ${what}'s id, from a list.` }) });
  const briefGet: ToolSpec<typeof None> = {
    name: "feed_prompt_get", kind: "observation", label: "Read the feed's brief", parameters: None,
    description: "Read the person's one feed brief: the plain text saying what their Feed covers. Read it before any change to it.",
    execute: async () => {
      const r = (await run({ op: "brief" })) as { brief: string; isDefault: boolean; building: boolean };
      return text(`${r.isDefault ? "(the default brief)\n" : ""}${r.brief}${r.building ? "\n(a build is running)" : ""}`);
    },
  };
  const BriefParams = Type.Object({ text: Type.String({ description: "The whole new brief: the current text with the person's change folded in." }) });
  const briefSet: ToolSpec<typeof BriefParams> = {
    name: "feed_prompt_update", kind: "observation", label: "Rewrite the feed's brief", mutates: true, parameters: BriefParams,
    description: "Replace the person's feed brief with its whole new text, only when they ask to change what their Feed covers. Read it first with feed_prompt_get and keep everything they did not ask to drop. A real change starts one build of fresh posts; posts already written do not change.",
    execute: async (_id, a) => {
      const r = (await run({ op: "brief-set", text: a.text })) as { changed: boolean; build: BuildWord };
      return text(`${r.changed ? "The brief is saved." : "Unchanged."} ${BUILD[r.build]}`, { build: r.build });
    },
  };
  const generate: ToolSpec<typeof None> = {
    name: "feed_generate", kind: "observation", label: "Start fresh posts", mutates: true, parameters: None,
    description: "Start one build of fresh posts from the brief, only when the person asks for new Feed posts now. Scheduled posts arrive on their own.",
    execute: async () => {
      const r = (await run({ op: "generate" })) as { build: BuildWord };
      return text(BUILD[r.build], { build: r.build });
    },
  };
  const CreateParams = Type.Object({ instruction: Type.String({ description: "The full brief for this one post: its subject and angle, from what the person asked." }) });
  const create: ToolSpec<typeof CreateParams> = {
    name: "feed_unit_create", kind: "observation", label: "Write one post", mutates: true, parameters: CreateParams,
    description: "Write one post on the person's Feed from their instruction, in the background. It returns at once; nothing announces the post. Acknowledge the ask and end your reply: never say it is live and never promise a time.",
    execute: async (_id, a) => {
      const r = (await run({ op: "generate", instruction: a.instruction })) as { build: BuildWord };
      return text(r.build === "started" ? "The post is being written in the background. Say it has started; never say it is live or promise a time." : BUILD[r.build], { build: r.build });
    },
  };
  const list: ToolSpec<typeof None> = {
    name: "feed_unit_list", kind: "observation", label: "List the Feed's posts", parameters: None,
    description: "List the posts on the person's Feed, newest first, each with its id, title, category and day. Find a post here before acting on it.",
    execute: async () => {
      const { units } = (await run({ op: "units" })) as { units: FeedUnit[] };
      return text(units.length ? units.map(unitLine).join("\n") : "The Feed has no posts.", { ids: units.map((u) => u.id) });
    },
  };
  const get: ToolSpec<ReturnType<typeof Id>> = {
    name: "feed_unit_get", kind: "observation", label: "Read a post", parameters: Id("post"),
    description: "Read one Feed post in full: its kicker, title, category, why it was made and its body. Read it before discussing or changing it.",
    execute: async (_id, a) => {
      const { unit } = (await run({ op: "unit", id: a.id })) as { unit: FeedUnit };
      return text(unitText(unit), { id: unit.id });
    },
  };
  const UpdateParams = Type.Object({ id: Type.String({ description: "The post's id, from feed_unit_list." }), title: Type.Optional(Type.String()), kicker: Type.Optional(Type.String()), category: Type.Optional(Type.String()), body: Type.Optional(Type.String({ description: "The whole new body, no link." })) });
  const update: ToolSpec<typeof UpdateParams> = {
    name: "feed_unit_update", kind: "observation", label: "Change a post", mutates: true, parameters: UpdateParams,
    description: "Replace fields of the one post the person asked you to change; each field given replaces the stored one whole. Never change a post unasked, and never rewrite posts to match a new brief.",
    execute: async (_id, a) => {
      const { unit } = (await run({ op: "unit-update", id: a.id, ...(a.title !== undefined ? { title: a.title } : {}), ...(a.kicker !== undefined ? { kicker: a.kicker } : {}), ...(a.category !== undefined ? { category: a.category } : {}), ...(a.body !== undefined ? { body: a.body } : {}) })) as { unit: FeedUnit };
      return text(`Changed ${unit.id}: "${unit.title}".`, { id: unit.id });
    },
  };
  const del: ToolSpec<ReturnType<typeof Id>> = {
    name: "feed_unit_delete", kind: "observation", label: "Delete a post", mutates: true, parameters: Id("post"),
    description: "Delete one Feed post for good; there is no undo. Only the post the person named: their ask naming it is the confirmation, so do not ask again; when their words fit more than one post, ask which, naming them. Say which post you deleted.",
    execute: async (_id, a) => {
      const { deleted } = (await run({ op: "unit-delete", id: a.id })) as { deleted: string };
      return text(`Deleted ${deleted}.`, { id: deleted });
    },
  };
  const ideaList: ToolSpec<typeof None> = {
    name: "idea_list", kind: "observation", label: "List the Ideas tab", parameters: None,
    description: "List the ideas on the person's Ideas tab, best first, each with its id, title and category. No tool removes or dismisses an idea: the person dismisses one from its card's options, and you never claim you did.",
    execute: async () => {
      const { tab } = (await run({ op: "ideas" })) as { tab: { featured: Idea[]; sections: Array<{ category: string; ideas: Idea[] }> } };
      const all = [...tab.featured, ...tab.sections.flatMap((s) => s.ideas)];
      return text(all.length ? all.map(ideaLine).join("\n") : "The Ideas tab is empty.", { ids: all.map((i) => i.id) });
    },
  };
  const ideaGet: ToolSpec<ReturnType<typeof Id>> = {
    name: "idea_get", kind: "observation", label: "Read an idea", parameters: Id("idea"),
    description: "Read one idea in full: its summary and how it works. When the person picks an idea, read it here, then do what it proposes.",
    execute: async (_id, a) => {
      const { idea } = (await run({ op: "idea", id: a.id })) as { idea: Idea };
      return text(ideaText(idea), { id: idea.id });
    },
  };
  const share: ToolSpec<ReturnType<typeof Id>> = {
    name: "idea_share", kind: "observation", label: "Share an idea", mutates: true, parameters: Id("idea"),
    description: "Publish an idea at a link others can open. Only when the person explicitly asks; never offer it. This deploy does not publish ideas, so it is refused: then tell the person you cannot share it, give no link, and do not publish it any other way (no page, file or message in its place).",
    execute: async (_id, a) => {
      await run({ op: "idea-share", id: a.id });
      return text("Shared.");
    },
  };
  return [
    { name: "feed", description: "the person's Feed: read and rewrite its brief on their ask, start fresh posts, write one post, list, read, change and delete posts", deferral: "names", tools: [briefGet, briefSet, generate, create, list, get, update, del] as ToolSpec[] },
    { name: "ideas", description: "the person's Ideas tab: list and read the ideas proposed to them (no tool dismisses one); sharing is refused", deferral: "names", tools: [ideaList, ideaGet, share] as ToolSpec[] },
  ];
}
