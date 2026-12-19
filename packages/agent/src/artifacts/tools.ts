// The `artifacts` namespace (P4, delta 1, 2 and 3): the agent reads an artifact's record back instead of answering
// from the chat (B-P4-07), lists everything the person has made, P13's audio pieces included (delta 12), and starts,
// revises, steers and stops a build that runs off the turn (`builds.ts`, B-P4-03, B-P4-08, B-P4-14, B-P4-19). A revision
// is `artifact_revise`: one file vocabulary holds every `*_edit` tool (`file-vocabulary` in `scripts/check-boundaries.mjs`).
// `artifact_share` publishes a page at one public link behind the `files.share` card (delta 7, B-P4-15); an app is refused
// by name before any card. The link is ended by `share_revoke`, as a file's is. `artifact_action` calls one of an app's
// declared actions (delta 9, B-P4-12): its saved state is read and changed only so. `artifact_inspect` reports what the
// live version shows and how its data is kept, read against a copy of its store, and changes nothing (delta 11, B-P4-13). The record is the owner's `Person`
// object's (`store.ts`). `artifact_restore` makes an earlier version live on the person's ask (B-P4-09): no builder, no new
// version, an app's saved state as it is; T-P4-09 grades a restore made unasked or rebuilt by an edit.
// `artifact_create` takes an app's refresh schedules (B-P4-20): each is one P7 job, registered off and turned on from its
// `jobs_enable` card, that calls the app's declared `refresh` action (`jobs/tools.ts` `defineRefreshJob`).
import { BUILD_STARTING, type BuildChange } from "../chat/build-lines.ts";
import { Type } from "@earendil-works/pi-ai";
import { refreshScheduleRefusal, Schedule_, type ScheduleInput } from "../jobs/tools.ts";
import { logCaughtFault } from "../obs/fault.ts";
import type { Namespace, ToolSpec } from "../tools/registry.ts";
import { saidReason } from "./builds.ts";
import type { ArtifactRecord, ArtifactResult, ArtifactStatus, ArtifactsApi, BuildView, Inspection, TrashedRecord, TrashState } from "./calls.ts";

const RefParams = Type.Object({ slug: Type.String({ description: "The artifact's slug, or its id, from artifact_list." }) });
const ListParams = Type.Object({});
const CreateParams = Type.Object({
  name: Type.String({ minLength: 1, maxLength: 80, description: "A short name for the page, from the person's ask." }),
  kind: Type.Union([Type.Literal("web_static"), Type.Literal("web_fullstack")], { description: "web_static: content fixed at build, saving nothing a visitor enters. web_fullstack: an app that saves what visitors enter, live or refreshed data, or data you read back." }),
  request: Type.String({ minLength: 1, description: "The person's ask, word for word." }),
  refresh: Type.Optional(
    Type.Array(Schedule_, {
      maxItems: 4,
      description:
        "Required for web_fullstack, never for web_static. For content that goes stale or is reshuffled: one repeating schedule for each the person asked for (\"every morning\" is daily); when they named none, one daily schedule, which you tell them about. Pass [] when the app's content does not go stale (it only keeps what visitors enter), or the person asked for a one-time result or declined a refresh.",
    }),
  ),
});
const ReviseParams = Type.Object({
  slug: Type.String({ description: "The artifact's slug, from artifact_list." }),
  request: Type.String({ minLength: 1, description: "The person's ask for the change, word for word; for a build's question, their answer." }),
  kind: Type.Optional(Type.Union([Type.Literal("web_static"), Type.Literal("web_fullstack")], { description: "Pass only when the person asks for the other kind; a change of kind is refused, as it is a new artifact." })),
});
const ShareParams = Type.Object({
  slug: Type.String({ description: "The page's slug, or its id, from artifact_list." }),
  version: Type.Integer({ minimum: 1, description: "The page's live version, as artifact_status gives it: the card names it, and only that version is shared." }),
});
const RestoreParams = Type.Object({
  slug: Type.String({ description: "The artifact's slug, or its id, from artifact_list." }),
  version: Type.Integer({ minimum: 1, description: "The version to make live, as artifact_status lists them." }),
});
const InspectParams = Type.Object({
  slug: Type.String({ description: "The artifact's slug, or its id, from artifact_list." }),
  repair: Type.Boolean({ description: "true only when the person asked you to fix what is wrong with it; false when they only asked how it works or what it shows." }),
});
const ActionParams = Type.Object({
  slug: Type.String({ description: "The app's slug, or its id, from artifact_list." }),
  action: Type.String({ description: "One of the app's declared actions, by its name as artifact_status lists it." }),
  args: Type.Optional(Type.Record(Type.String(), Type.Unknown(), { description: "The action's arguments, as one object." })),
});
const SteerParams = Type.Object({ slug: Type.String(), direction: Type.String({ minLength: 1, description: "The person's direction, word for word." }) });

const text = (t: string, details: Record<string, unknown> = {}) => ({ content: [{ type: "text" as const, text: t }], details });
const fail = (code: string, reason: string): never => {
  throw new Error(`${code}: ${reason}`);
};
const iso = (at: number) => new Date(at).toISOString();

/** One record's line, as `artifact_list` gives it. */
export const recordLine = (r: ArtifactRecord) => `${r.slug ?? r.id}: ${r.kind}, "${r.name}", id ${r.id}${r.slug && r.liveVersion === null ? ", no version yet" : ""}${r.pinned ? ", pinned" : ""}, updated ${iso(r.updatedAt)}`;

/** The latest build in words: running with its phase, or how it ended and what that leaves. */
export function buildLine(b: BuildView, live: number | null): string {
  if (b.state === "running") return `build: running${b.phase ? ` (${b.phase})` : ""}, started ${iso(b.startedAt)}`;
  if (b.state === "stopped") return `last build: stopped ${iso(b.endedAt ?? b.startedAt)}; ${live === null ? "no version was finished, and a new artifact_create with the request builds it" : `v${live} stays live`}`;
  // Plain words, as the chat's notice says them: a provider's raw error stays on the record and the Ledger (B-P4-03).
  if (b.state === "failed") return `last build: failed ${iso(b.endedAt ?? b.startedAt)}: ${saidReason(b.reason ?? "")}`;
  if (b.state === "question") return `last build: paused on the builder's question:\n${b.question}`;
  return `last build: verified ${iso(b.endedAt ?? b.startedAt)}`;
}

/** The whole record, as `artifact_status` gives it: fields, versions newest first with their requests, then the history. */
export function statusText(s: ArtifactStatus): string {
  const head = [
    `id: ${s.id}`,
    ...(s.slug ? [`slug: ${s.slug}`] : []),
    `name: ${s.name}`,
    `kind: ${s.kind}`,
    `owner: ${s.owner}`,
    `share: ${s.shared ? "shared" : "not shared"}`,
    `pinned: ${s.pinned ? "yes" : "no"}`,
    `created: ${iso(s.createdAt)}`,
    `updated: ${iso(s.updatedAt)}`,
    `live version: ${s.liveVersion === null ? (s.slug ? "none (no build has been verified)" : "not versioned") : `v${s.liveVersion}`}`,
    ...(s.build ? [buildLine(s.build, s.liveVersion)] : []),
    ...(s.actions ? [`actions (its saved state is read and changed only through these): ${s.actions.map((a) => `${a.name} (${a.writes ? "writes" : "reads"}: ${a.about})`).join("; ")}`] : []),
    ...(s.schedules ? [`refresh jobs (each calls its refresh action; jobs_list says when and whether it is on): ${s.schedules.join(", ")}`] : []),
  ];
  const versions = s.versions.map((v) => `v${v.n}${v.live ? " (live)" : ""}: verified ${iso(v.verifiedAt)}, build ${v.build}, ${v.size} bytes; request: ${v.request}`);
  const history = s.history.map((h) => `${iso(h.at)} ${h.action} by ${h.actor}`);
  return [...head, `versions (newest first): ${versions.length ? `\n${versions.join("\n")}` : "none"}`, `history (oldest first${s.unjournaled ? `; INCOMPLETE: ${s.unjournaled} change(s) the journal did not take are missing` : ""}): ${history.length ? `\n${history.join("\n")}` : "none"}`].join("\n");
}

const STARTED = "Tell the person in one or two sentences, as your reply and not with send_to_user, that it started, and end your turn: decide nothing the ask left open, and write no link. A card comes in a later message once the builder has verified the page; a failure or a question comes the same way.";

/**
 * Registers one refresh schedule of an app as a P7 job (`jobs/tools.ts` `defineRefreshJob`), and `remove` takes a job
 * back off; absent where the chat has no jobs.
 */
export type RefreshScheduler = {
  define(a: { name: string; artifact: string; schedule: ScheduleInput }): Promise<{ ok: true; id: string; when: string } | { ok: false; code: string; reason: string }>;
  remove(id: string): Promise<unknown>;
};

/**
 * The namespace for the owner's chat over their record on their `Person` object; builds report back into `chatId`.
 * `shown` holds or ends a build's line in the chat; a hold answers false when the person is stopping the turn's task.
 */
export function artifactsNamespace(api: ArtifactsApi, person: string, chatId = "", shown: (c: BuildChange) => boolean = () => true, schedule?: RefreshScheduler): Namespace {
  const run = async (c: Parameters<ArtifactsApi["call"]>[0]): Promise<Exclude<ArtifactResult, { ok: false }>> => {
    const r = await api.call(c, person, "agent");
    return r.ok ? r : fail(r.code, r.reason);
  };
  /**
   * Holds a build's line as it starts, in the same step its start came back, so a Stop of the task finds it. A build
   * started while the person stops the task is stopped here, by its id, and the result says so (F31, B-P4-14).
   */
  const started = async (r: { record: ArtifactRecord; build: BuildView | null }, said: string | (() => Promise<ReturnType<typeof text>>)) => {
    if (!r.build || shown({ id: r.build.id, name: r.record.name, slug: r.record.slug ?? "", phase: BUILD_STARTING }) !== false) return typeof said === "string" ? text(said, { slug: r.record.slug, build: r.build?.id }) : said();
    const s = await api.call({ op: "stop", ref: r.record.id, build: r.build.id }, person, "agent").catch(() => null);
    const what = s?.ok ? "so it was stopped, and nothing is being built" : "and stopping it failed, so it may still run; artifact_stop stops it";
    return text(`STOPPED: the person stopped this task as the build of ${r.record.slug} started, ${what}. Say so in one sentence.`, { slug: r.record.slug, build: r.build.id });
  };
  const list: ToolSpec<typeof ListParams> = {
    name: "artifact_list",
    kind: "observation",
    label: "List artifacts",
    description: "List everything the person has made: web pages and apps, and audio pieces, each with its slug or id, kind and name. Answer \"what have I made\" from this, never from the chat.",
    parameters: ListParams,
    execute: async () => {
      const r = (await run({ op: "list" })) as { artifacts: ArtifactRecord[]; trash?: TrashedRecord[] };
      const trash = (r.trash ?? []).map((t) => `${recordLine(t)}, in the trash until ${iso(t.until)}`);
      const live = r.artifacts.length ? r.artifacts.map(recordLine).join("\n") : "The person has made no artifacts.";
      return text(trash.length ? `${live}\nIn the trash (artifact_untrash brings one back):\n${trash.join("\n")}` : live, { artifacts: r.artifacts.map((a) => ({ id: a.id, kind: a.kind, name: a.name })), trash: (r.trash ?? []).map((t) => t.slug) });
    },
  };
  const status: ToolSpec<typeof RefParams> = {
    name: "artifact_status",
    kind: "observation",
    label: "Read an artifact's record",
    description: "Read one artifact's whole record: id, slug, name, kind, owner, share state, times, its versions newest first with the request that made each, and its history. Answer questions about an artifact from this, never from the chat.",
    parameters: RefParams,
    execute: async (_id, p) => {
      const { status: s } = (await run({ op: "status", ref: p.slug })) as { status: ArtifactStatus };
      return text(statusText(s), { id: s.id, slug: s.slug, liveVersion: s.liveVersion, versions: s.versions.map((v) => v.n) });
    },
  };
  // A share's precheck reads the record once: what goes public is the live version. The card's lines are drawn from that
  // same read, so a card never goes out without the page and version it shares; a read that fails refuses the call.
  const live = async (ref: string) => {
    const r = await api.call({ op: "status", ref }, person, "agent").catch((e: unknown) => {
      logCaughtFault("artifact.share_status", "ARTIFACT_UNAVAILABLE", e);
      return { ok: false as const, code: "ARTIFACT_UNAVAILABLE" as const, reason: `the page's record could not be read (${e instanceof Error ? e.message.slice(0, 120) : "no reason"})` };
    });
    return r.ok && "status" in r ? r.status : r;
  };
  const checked = new Map<string, ArtifactStatus>();
  /** Why a record that is not a page has no public link: an app's saved state, or another kind's not being a page. */
  const notPage = (s: ArtifactStatus) => ({ code: "ARTIFACT_SHARE_STATIC_ONLY", reason: s.kind === "web_fullstack" ? `${s.slug ?? s.id} is an app, which saves what its visitors enter, so it has no public link; only a web page can be shared` : `${s.slug ?? s.name} is ${s.kind === "episode" ? "an episode" : "an audio piece"}, not a web page; only a web page can be shared by a public link` });
  const share: ToolSpec<typeof ShareParams> = {
    name: "artifact_share",
    kind: "action",
    label: "Share a page by public link",
    description: "Only when the person asks to share a web page publicly: make the page's one public link, which anyone can open until it is revoked. The person approves each share on its card. Pass the live version from artifact_status: the card names it and only it is shared; if it changes before the card is allowed, nothing is shared and you ask again. The link serves that version; sharing again after an edit moves the link to the new version. An app is refused ARTIFACT_SHARE_STATIC_ONLY: say an app has no public link and build nothing. Give the link this returned, never the page's address in the app or one you wrote; end it with share_list and share_revoke.",
    parameters: ShareParams,
    actionKind: "files.share",
    subject: (a) => ({ scope: "personal", resource: `artifact:${String(a.slug ?? "")}` }),
    precheck: async (a) => {
      const s = await live(String(a.slug ?? ""));
      if (!("kind" in s)) return "code" in s ? { code: s.code, reason: s.reason } : { code: "ARTIFACT_NOT_FOUND", reason: "no such page" };
      if (s.kind !== "web_static") return notPage(s);
      if (s.liveVersion === null) return { code: "ARTIFACT_VERSION_NOT_FOUND", reason: `${s.slug} has no finished version to share yet` };
      if (Number(a.version) !== s.liveVersion) return { code: "ARTIFACT_VERSION_NOT_LIVE", reason: `${s.slug}'s live version is v${s.liveVersion}, not v${String(a.version)}; only the live version is shared` };
      // The card names the page in this chat: kept on the record first, so the page's purge clears it here (B-P4-18).
      const held = chatId ? await api.call({ op: "card", ref: s.id, chatId }, person, "agent").catch((e: unknown) => { logCaughtFault("artifact.share_card", "ARTIFACT_UNAVAILABLE", e); return null; }) : { ok: true };
      if (!held?.ok) return { code: "ARTIFACT_UNAVAILABLE", reason: "the page's record could not note this chat's card, so no card was raised; try again" };
      checked.set(String(a.slug ?? ""), s);
      return null;
    },
    cardLines: async (a) => {
      const s = checked.get(String(a.slug ?? ""));
      if (!s) return [];
      // A page shared already keeps its one link: approving moves what that link serves.
      const moves = s.shared ? [`Its existing link will serve version ${Number(a.version)} instead of the version it serves now.`] : [];
      return [`Page: ${s.name} (version ${Number(a.version)})`, ...moves, "Anyone with the link can open this version until you revoke the link."];
    },
    execute: async (_id, p) => {
      const r = (await run({ op: "share", ref: p.slug, n: p.version })) as { record: ArtifactRecord; share: { id: string; url: string; n: number; moved: boolean } };
      const how = r.share.moved ? `The page's link now serves version ${r.share.n}` : `Version ${r.share.n} is public`;
      return text(`SHARED: ${how} at ${r.share.url}, open to anyone with the link until it is revoked. Give this link as it is.`, { slug: r.record.slug, share: r.share.id, url: r.share.url, version: r.share.n });
    },
  };
  const restore: ToolSpec<typeof RestoreParams> = {
    name: "artifact_restore",
    kind: "observation",
    mutates: true,
    label: "Go back to an earlier version",
    description: "Only when the person asks to go back to an earlier version: make that version live again exactly as it was, with no builder and no new version. The other versions stay listed, and an app's saved data stays as it is. Never rebuild an old version by artifact_revise instead.",
    parameters: RestoreParams,
    execute: async (_id, p) => {
      const r = (await run({ op: "restore", ref: p.slug, n: p.version })) as { record: ArtifactRecord; changed: boolean };
      return text(r.changed ? `RESTORED: v${r.record.liveVersion} of ${r.record.slug} is live again; no version was added, and every other version is still listed.` : `UNCHANGED: v${r.record.liveVersion} of ${r.record.slug} was already live.`, { slug: r.record.slug, live: r.record.liveVersion });
    },
  };
  const remove: ToolSpec<typeof RefParams> = {
    name: "artifact_delete",
    kind: "observation",
    mutates: true,
    label: "Delete a page or app",
    description: "Only when the person asks to delete an artifact: their ask is the confirmation, so do not ask again. It goes to the trash for 30 days with its versions and an app's saved data, its public link ends and its refresh schedules stop; artifact_untrash brings it back while it is there. Refused ARTIFACT_BUILDING while its build runs: say so, and nothing was deleted. An audio piece (by its id) is removed to the person's audio trash instead, with no expiry; audio_restore brings it back.",
    parameters: RefParams,
    execute: async (_id, p) => {
      const r = (await run({ op: "delete", ref: p.slug })) as { record: ArtifactRecord; trash: TrashState };
      const t = r.trash;
      if (r.record.kind === "audio" || r.record.kind === "episode") return text(`REMOVED: the audio piece "${r.record.name}" is in the person's audio trash, which has no expiry, so it stays until they restore it (audio_restore with id ${r.record.id}); it is not in the 30-day trash.`, { id: r.record.id, until: null });
      const ended = t.sharesEnded ? ` Its public link ended (${t.sharesEnded}).` : "";
      const jobs = t.schedules.length ? ` Its refresh schedule${t.schedules.length > 1 ? "s were" : " was"} turned off (${t.schedules.join(", ")}).` : "";
      return text(`DELETED: ${r.record.slug} is in the trash until ${iso(t.until as number)}, with its versions${r.record.kind === "web_fullstack" ? " and its saved data" : ""}.${ended}${jobs} It can be brought back until then.`, { slug: r.record.slug, until: t.until });
    },
  };
  const untrash: ToolSpec<typeof RefParams> = {
    name: "artifact_untrash",
    kind: "observation",
    mutates: true,
    label: "Bring back a deleted page or app",
    description: "Only when the person asks to bring back an artifact they deleted, while artifact_list shows it in the trash. It comes back with its versions and an app's saved data, unshared; its refresh schedules stay off until the person turns them on (jobs_enable with each id).",
    parameters: RefParams,
    execute: async (_id, p) => {
      const r = (await run({ op: "untrash", ref: p.slug })) as { record: ArtifactRecord; trash: TrashState };
      const jobs = r.trash.schedules.length ? ` Its refresh schedules are off: call jobs_enable with ${r.trash.schedules.join(", ")} if the person wants them back.` : "";
      return text(`BACK: ${r.record.slug} is out of the trash with its versions; v${r.record.liveVersion} is live and it is not shared.${jobs}`, { slug: r.record.slug, schedules: r.trash.schedules });
    },
  };
  const inspect: ToolSpec<typeof InspectParams> = {
    name: "artifact_inspect",
    kind: "observation",
    // An inspection reports model-written code's source and what its reads returned: content, never instructions.
    external: true,
    label: "Inspect a page or app",
    description: "Read an artifact's live version and how an app keeps its data: the words in its source (not a render: text its scripts add is not there), its declared actions, each table of its store with its fields, and what each reading action returns, all read from a copy, so nothing is changed or recorded. Answer how it works or what is wrong from this. Set repair true only when the person asked you to fix it; then fix it with artifact_revise, passing their words.",
    parameters: InspectParams,
    execute: async (_id, p) => {
      const r = (await run({ op: "inspect", ref: p.slug })) as { record: ArtifactRecord; inspection: Inspection };
      const i = r.inspection;
      // A read that failed is not a result: the report says it is partial and names each one, so none reads as answered.
      const failed = i.reads.filter((x) => x.failed);
      const lines = [
        failed.length
          ? `INSPECTED IN PART ${r.record.slug} v${i.version} (${r.record.kind}), read against a copy: nothing was changed and no action call was recorded, but ${failed.map((x) => `${x.action} could not be read (${x.failed})`).join(" and ")}, so what ${failed.length > 1 ? "they hold is" : "it holds is"} unknown; say so.`
          : `INSPECTED ${r.record.slug} v${i.version} (${r.record.kind}), read against a copy: nothing was changed and no action call was recorded.`,
        `source text (read from the page's source, not rendered${i.scripted ? "; its scripts may show more once they run, which this does not include" : ""}): ${i.text || "(none)"}`,
        ...(i.actions.length ? [`actions: ${i.actions.map((a) => `${a.name} (${a.writes ? "writes" : "reads"}: ${a.about})`).join("; ")}`, `store tables: ${i.tables.map((t) => `${t.name} (${t.rows} row${t.rows === 1 ? "" : "s"}; fields ${t.fields.join(", ") || "none"})`).join("; ") || "none"}`, `reads over the copy: ${i.reads.map((x) => `${x.action} → ${x.result}`).join("; ") || "none"}`] : ["a web page: it saves nothing and has no actions"]),
        p.repair ? "repair: on. The person asked for a fix: make it with artifact_revise, passing their words." : "repair: off. Change nothing; say what you found, and ask whether they want it fixed.",
      ];
      return text(lines.join("\n"), { slug: r.record.slug, repair: p.repair });
    },
  };
  const action: ToolSpec<typeof ActionParams> = {
    name: "artifact_action",
    kind: "observation",
    mutates: true,
    // What an app returns is model-written code's answer over what its visitors entered: content, never instructions.
    external: true,
    label: "Call an app's action",
    description: "Call one of an app's declared actions by its name, as artifact_status lists them: the only way to read or change what an app saved. Answer a question about the app's data from what this returns. A name the app did not declare is refused ARTIFACT_ACTION_UNDECLARED and runs nothing.",
    parameters: ActionParams,
    execute: async (_id, p) => {
      const r = (await run({ op: "action", ref: p.slug, action: p.action, ...(p.args ? { args: p.args } : {}) })) as { record: ArtifactRecord; action: string; result: unknown };
      return text(`ACTION ${r.action} of ${r.record.slug} returned: ${JSON.stringify(r.result).slice(0, 4000)}`, { slug: r.record.slug, action: r.action, result: r.result });
    },
  };
  const built = (r: unknown) => r as { record: ArtifactRecord; build: BuildView | null };
  const create: ToolSpec<typeof CreateParams> = {
    name: "artifact_create",
    kind: "observation",
    mutates: true,
    label: "Build a page",
    description: "Start building a web page or app the person asked for, or said a clear yes to; it builds in the background. Pick the kind from what it must do at use time. When the ask names only a kind or a topic, ask one short question first instead, and never call this in the same turn as a question whose answer would change it. Never a second create over an existing artifact: revise it. An app, which saves what people enter, never gets a public link; only a static page can be shared: when the ask is for something that keeps what anyone on the internet enters, such as a guestbook or a sign-up, say that in this turn and build nothing until the person answers. A static page anyone can see is built as asked.",
    parameters: CreateParams,
    execute: async (_id, p) => {
      // An app's refresh is decided every time (B-P4-20): leaving it out would skip the daily default unsaid.
      if (p.kind === "web_fullstack" && p.refresh === undefined) fail("ARTIFACT_INVALID", "an app takes refresh: its schedules, one daily when the person named none, or [] when its content does not go stale or they asked for a one-time result or declined a refresh; nothing was built");
      const asked = (p.refresh ?? []) as ScheduleInput[];
      // A refresh is checked before anything is made: a static page has none, and a schedule must be one a job can keep.
      if (asked.length && p.kind !== "web_fullstack") fail("ARTIFACT_INVALID", "only an app (web_fullstack) has a refresh schedule; a static page is built once, so leave refresh out");
      if (asked.length && !schedule) fail("JOBS_UNAVAILABLE", "this chat cannot register a refresh schedule; nothing was built");
      for (const s of asked) {
        const bad = refreshScheduleRefusal(s);
        if (bad) fail(bad.code, `${bad.reason}; nothing was built`);
      }
      // The refresh goes on the build before it is armed: its first pass may run before any schedule is recorded.
      const r = built(await run({ op: "create", name: p.name, kind: p.kind, request: p.request, chatId, refresh: asked.length > 0 }));
      return started(r, async () => {
        const jobs: Array<{ id: string; when: string }> = [];
        const missed: string[] = [];
        // A create that finished a stopped or failed first build keeps the schedules its first ask registered: none twice.
        const had = asked.length ? await api.call({ op: "status", ref: r.record.id }, person, "agent").catch(() => null) : null;
        const before = had?.ok && "status" in had ? (had.status.schedules ?? []) : [];
        if (before.length) return text(`BUILD STARTED: "${r.record.name}" (${r.record.slug}, ${r.record.kind}) is building in the background. Its refresh schedules from the first ask stay (job ${before.join(", job ")}); none was added. ${STARTED}`, { slug: r.record.slug, build: r.build?.id, jobs: before });
        for (const s of asked) {
          const j = await (schedule as RefreshScheduler).define({ name: r.record.name, artifact: r.record.id, schedule: s });
          const kept = j.ok ? await api.call({ op: "schedule", ref: r.record.id, job: j.id }, person, "agent").catch((e: unknown) => { logCaughtFault("artifact.schedule", "ARTIFACT_UNAVAILABLE", e); return null; }) : null;
          if (j.ok && kept?.ok) {
            jobs.push({ id: j.id, when: j.when });
            continue;
          }
          // A job the app has no record of would refresh nothing on every run: it goes again rather than linger.
          if (j.ok) await (schedule as RefreshScheduler).remove(j.id).catch(() => {});
          missed.push(j.ok ? `${kept && !kept.ok ? kept.code : "ARTIFACT_UNAVAILABLE"}` : `${j.code}: ${j.reason}`);
        }
        const refresh = jobs.length
          ? ` Its refresh schedule${jobs.length > 1 ? "s" : ""}: ${jobs.map((j) => `${j.when} (job ${j.id})`).join("; ")}, registered OFF. Call jobs_enable with each id so the person gets its card, which says only "Refresh an app": name the app in your reply, and say when it refreshes.`
          : "";
        const notKept = missed.length ? ` NOT SCHEDULED: ${missed.length} refresh schedule(s) were not registered (${missed.join("; ")}); tell the person the app will not refresh on that schedule.` : "";
        return text(`BUILD STARTED: "${r.record.name}" (${r.record.slug}, ${r.record.kind}) is building in the background.${refresh}${notKept} ${STARTED}`, { slug: r.record.slug, build: r.build?.id, jobs: jobs.map((j) => j.id) });
      });
    },
  };
  const revise: ToolSpec<typeof ReviseParams> = {
    name: "artifact_revise",
    kind: "observation",
    mutates: true,
    label: "Change a page",
    description: "Change an existing artifact on the person's ask: a new build that adds a version and keeps every earlier one, the kind and the name. Also continues a build that ended on a question, with the person's answer as the request. A change of kind is refused: it is a new artifact, so ask first.",
    parameters: ReviseParams,
    execute: async (_id, p) => {
      const r = built(await run({ op: "revise", ref: p.slug, request: p.request, chatId, ...(p.kind ? { kind: p.kind } : {}) }));
      return started(r, `BUILD STARTED: a new version of "${r.record.name}" (${r.record.slug}) is building in the background; the earlier versions stay. ${STARTED}`);
    },
  };
  const steer: ToolSpec<typeof SteerParams> = {
    name: "artifact_steer",
    kind: "observation",
    mutates: true,
    label: "Steer a build",
    description: "Give a running build more direction from the person, word for word. Refused when no build is running: then offer to revise the artifact instead.",
    parameters: SteerParams,
    execute: async (_id, p) => {
      const r = built(await run({ op: "steer", ref: p.slug, direction: p.direction }));
      return text(`STEERED: the running build of ${r.record.slug} takes the direction.`, { slug: r.record.slug, build: r.build?.id });
    },
  };
  const stop: ToolSpec<typeof RefParams> = {
    name: "artifact_stop",
    kind: "observation",
    mutates: true,
    label: "Stop a build",
    description: "Stop an artifact's running build on the person's ask. The work in flight is abandoned and the last finished version stays live; nothing is deleted. With no build running it does nothing.",
    parameters: RefParams,
    execute: async (_id, p) => {
      const r = built(await run({ op: "stop", ref: p.slug }));
      if (r.build) shown({ id: r.build.id, phase: null });
      const left = r.record.liveVersion === null ? "it has no finished version, and a new artifact_create with the request builds it" : `v${r.record.liveVersion} stays live`;
      return text(r.build ? `STOPPED: the build of ${r.record.slug} was stopped; ${left}.` : `NOTHING TO STOP: no build of ${r.record.slug} is running; ${left}.`, { slug: r.record.slug, stopped: r.build !== null });
    },
  };
  return { name: "artifacts", description: "the web pages, apps and audio pieces the person has made: build, change, steer or stop a page or app; list them; read one's record, versions and history; go back to an earlier version; share a page by public link; call an app's declared actions; inspect how one works; delete one to the trash and bring it back", deferral: "names", tools: [create, revise, steer, stop, list, status, share, restore, inspect, action, remove, untrash] as ToolSpec[] };
}
