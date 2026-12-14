// The app's pages beyond chat (M14.2): the chat list with the person's main chat, the approvals
// waiting across their chats, the library (their files, MEMORY.md and skills), their jobs with run
// history, and the settings for their loops. The person comes from the verified session and every
// object decides again where the data lives: the `Person` answers only its own person, a `Chat` lists
// cards only to its owner, a `Job` answers only its owner. Writes must come from the app's own page,
// as the vault's and delivery's do. A part that could not be read is said with its code, never shown
// as empty.

import type { TaskRecord, TaskResult, TasksResult } from "../chat/activity.ts";
import type { CardView } from "../chat/cards.ts";
import { type HistoryCall, historyRoute } from "../files/journaled.ts";
import type { LinkResult, ServedResult } from "../files/links.ts";
import { JOB_ID } from "../jobs/body.ts";
import { nextSlotAfter } from "../jobs/schedule.ts";
import { runWord, statusWords } from "../jobs/status-words.ts";
import type { JobStatus } from "../jobs/store.ts";
import type { GoalCall, GoalRecord, GoalResult } from "../goals/store.ts";
import type { FeedCall, FeedResult } from "../feed/store.ts";
import { feedRoutes } from "./feed-routes.ts";
import type { ChatEntry, ChatsCall } from "../person/chats.ts";
import { SPEAKERS } from "../speech/speech.ts";
import type { ArtifactCall, ArtifactResult } from "../artifacts/calls.ts";
import { artifactRoutes } from "./artifact-routes.ts";
import { type AttachmentDirectory, attachmentRoutes } from "./attachment-routes.ts";
import { type ConnectorReads, connectorRoutes } from "./connector-routes.ts";
import { type MemoryPage, memoryRoutes } from "./memory-routes.ts";
import { servedResponse } from "./share-routes.ts";

type Refusal = { ok: false; code: string; reason?: string };

export interface AppJob {
  inspect(by: string): Promise<{ ok: true; job: unknown; runs: Array<Record<string, unknown>> } | Refusal>;
  /** `signal` and `code` say how the run stands when it ended at once (a gate that failed or was blocked). */
  runNow(by: string): Promise<{ ok: true; signal?: string | null; code?: string | null } | Refusal>;
  remove(by: string): Promise<{ ok: true } | Refusal>;
  enable(by: string): Promise<{ ok: true } | Refusal>;
  disable(by: string): Promise<{ ok: true } | Refusal>;
}

export interface AppDirectory extends ConnectorReads {
  chats(person: string, call: ChatsCall): Promise<{ ok: true; main?: string; last?: string; chats?: ChatEntry[]; chatId?: string } | Refusal>;
  /** When one of the person's chats last had something to show (M29.3), answered by that `Chat` for its owner. */
  chatLast(person: string, chatId: string): Promise<{ ok: true; at: number | null } | Refusal>;
  cards(person: string, chatId: string): Promise<CardView[] | null>;
  jobIds(person: string): Promise<string[] | null>;
  job(person: string, id: string): AppJob;
  /** The person's files with the first lines of each small one (M23.4), as their own `Person` lists them. */
  files(person: string): Promise<{ ok: true; files: unknown[] } | Refusal>;
  /** One page of one file's numbered lines; the `Person` decides who may read it and which paths exist. */
  fileRead(person: string, path: string, from: number): Promise<{ ok: true; path: string; size: number; total: number; lines: Array<{ n: number; text: string }>; next: number | null } | Refusal>;
  fileRename(person: string, path: string, to: string): Promise<{ ok: true; path: string; to: string } | Refusal>;
  filePin(person: string, path: string, pinned: boolean): Promise<{ ok: true; path: string; pinned: boolean } | Refusal>;
  /** Deletes the file, ends every share of it and journals `files.delete` with the person as actor (F101). */
  fileDelete(person: string, path: string): Promise<{ ok: true; path: string } | Refusal>;
  /** The person's shares from their `Person` (F101, B-P11-13): each id, file and expiry, for the app and the chat's share card. */
  shares(person: string): Promise<{ ok: true; shares: unknown[] } | Refusal>;
  /** The person's versions and trash (F103, D-0028 proposed), each call decided by their own `Person` for them alone. */
  fileHistory(person: string, call: HistoryCall): Promise<{ ok: true } | Refusal>;
  /** A short-lived signed download or preview link to one of the person's files (M24.3), made by their `Person`. */
  fileLink(person: string, path: string, download: boolean): Promise<LinkResult>;
  /** A signed link presented with the session: the `Person` checks signature, expiry and owner, then serves the bytes. */
  fileLinked(person: string, link: { path: string; exp: string; sig: string }): Promise<ServedResult>;
  loops(person: string): Promise<unknown>;
  /** The person's audio pieces (F72): their `Person`'s `audio_items` rows, which the Library's Audio section lists. */
  audio?(person: string): Promise<{ ok: true; items: unknown[] } | Refusal>;
  /** The person's artifacts (P4), the viewer's reads answered by their own `Person` for them alone. */
  artifacts?(person: string, call: ArtifactCall): Promise<ArtifactResult>;
  /** The person's voice (F72): read for Settings > Voice, and set there with writer `settings` and a journal row. */
  voice?(person: string): Promise<{ ok: true; speaker: string; set: boolean } | Refusal>;
  voiceSet?(person: string, speaker: string): Promise<{ ok: true; speaker: string } | Refusal>;
  /** The composer's /clear and /status (G-02), answered by that `Chat` for its owner alone. */
  chatSlash?(person: string, chatId: string, op: "clear" | "status"): Promise<{ ok: boolean; code?: string }>;
  /** The usage display /usage on|off sets (G-02), the person's own preference in their `Person`. */
  usagePref?(person: string): Promise<{ ok: true; usage: boolean } | Refusal>;
  usagePrefSet?(person: string, on: unknown): Promise<{ ok: true; usage: boolean } | Refusal>;
  /** The person's goals and tracked items (P17, D-0039), each call decided by their own `Person` as the person. */
  goals?(person: string, call: GoalCall): Promise<GoalResult>;
  /** The person's feed and ideas (P20, D-0041), each call decided by their own `Person` as the person. */
  feed?(person: string, call: FeedCall): Promise<FeedResult>;
  /** The person's uploads (M24.3): their `Person` keeps the rows and decides every read; the bytes are in the bucket. */
  attachments?: AttachmentDirectory;
  /** One chat's newest tasks (F12), answered by that `Chat` for its owner alone. */
  chatTasks(person: string, chatId: string): Promise<TasksResult>;
  /** One task of a chat by its anchor turn (F12) with its steps, the summary last (F13), answered by that `Chat` for its owner alone. */
  chatTask(person: string, chatId: string, turnId: string): Promise<TaskResult>;
  /** Stops a running task (F31): its turn, or the delegation still out once its turn ended. */
  chatTaskStop(person: string, chatId: string, turnId: string): Promise<{ ok: boolean; code?: string }>;
  /** The owner's memory page and its forget (D-0043), each call made by their own `Person` as the person. */
  memoryPage?: MemoryPage;
  /** One home file read for its owner: its lines and when it last changed. */
  homeFile(person: string, path: "IDENTITY.md" | "SOUL.md" | "MEMORY.md"): Promise<unknown>;
  now(): number;
  setLoop(person: string, loop: unknown, patch: { enabled?: unknown; budget?: unknown }): Promise<unknown>;
}

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const failed = (r: unknown) => (r as { ok?: boolean }).ok === false;
const statusOf = (code: string) => (/NOT_OWNER|NOT_YOURS/.test(code) ? 403 : /NOT_FOUND|UNKNOWN/.test(code) ? 404 : /MAIN_REFUSED|EXISTS|IN_PROGRESS/.test(code) ? 409 : 400);
/** A goal route's record id and what it does to it (P17): read with none, or status, rename or delete. */
const GOAL_PATH = /^\/app\/goals\/((?:goal|tracked)_[0-9a-f-]{36})(?:\/(status|rename|delete))?$/;
/** A goal or tracked item as the Goals tab draws a row: its title, its current state under it, and what it is. */
const goalItem = (r: GoalRecord) => ({ id: r.id, title: r.title, sub: r.currentState, kind: r.kind, done: r.status === "completed", completedAt: r.completedAt });
const CHAT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Decided cards the Approvals page keeps showing, the latest first. */
export const DECIDED_SHOWN = 20;
/** Tasks the Activity tab shows across the person's chats (F12): the newest first. */
export const TASKS_SHOWN = 100;
/** Runs shown per job: the latest first. */
export const RUNS_SHOWN = 10;

type Run = { runId: string; phase: string; signal: string | null; scheduledFor: number; updatedAt: number; manual: boolean; code: string | null };
type Inspected = { runs: Run[]; outbox?: Array<{ runId: string | null; state: string }> };
/** Each run with its word (F31, P5 delta 5): the same `runWord` for the dialog's Run history and the Activity row. */
const worded = (s: Inspected) => s.runs.map((r) => ({ ...r, word: runWord(r, s.outbox ?? []) }));

/**
 * The finished runs of the person's jobs as Activity rows (F31, B-P5-09): each with its job's title and its word, newest
 * first, at most `RUNS_SHOWN` per job; a job that could not be read is named with its code, never left out.
 */
async function jobRuns(dir: AppDirectory, person: string): Promise<{ runs: Array<Record<string, unknown>>; jobsUnread: Array<{ id: string; code: string }> }> {
  const ids = (await dir.jobIds(person)) ?? [];
  const runs: Array<Record<string, unknown>> = [];
  const jobsUnread: Array<{ id: string; code: string }> = [];
  for (const id of ids) {
    const s = await part(() => dir.job(person, id).inspect(person));
    if (failed(s)) {
      jobsUnread.push({ id, code: (s as Refusal).code });
      continue;
    }
    const title = ((s as { job: { def?: { title?: string } } | null }).job?.def?.title ?? "") || id;
    for (const r of worded(s as unknown as Inspected).filter((x) => x.word).slice(-RUNS_SHOWN)) runs.push({ jobId: id, title, runId: r.runId, scheduledFor: r.scheduledFor, at: r.updatedAt, manual: r.manual, code: r.code, word: r.word });
  }
  runs.sort((a, b) => Number(b.at) - Number(a.at));
  return { runs, jobsUnread };
}
/** Pages of 200 lines one file read walks; a file longer than this is answered `complete: false`, never as whole. */
export const FILE_PAGES = 100;

/** The types a file is served as, by extension; anything else is plain text. A download is never sniffed or run. */
export const FILE_TYPES: Record<string, string> = {
  md: "text/markdown; charset=utf-8", markdown: "text/markdown; charset=utf-8", txt: "text/plain; charset=utf-8", html: "text/plain; charset=utf-8",
  htm: "text/plain; charset=utf-8", csv: "text/plain; charset=utf-8", json: "text/plain; charset=utf-8", pdf: "application/pdf", svg: "image/svg+xml",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", mp3: "audio/mpeg",
};

/** A file's lines read to the end or to the page bound, so the caller says whether it holds the whole file. */
async function wholeFile(dir: AppDirectory, person: string, path: string) {
  let from = 1;
  const lines: string[] = [];
  for (let page = 0; page < FILE_PAGES; page++) {
    const r = await dir.fileRead(person, path, from);
    if (r.ok === false) return r;
    for (const l of r.lines) lines.push(l.text);
    if (r.next === null) return { ok: true as const, path: r.path, size: r.size, text: lines.join("\n"), complete: true };
    from = r.next;
  }
  return { ok: true as const, path, size: 0, text: lines.join("\n"), complete: false };
}

/** Settled reads: each part is its value or its refusal code, so one failure does not blank the page. */
async function part<T>(read: () => Promise<T>): Promise<T | { ok: false; code: string }> {
  try {
    return await read();
  } catch (e) {
    return { ok: false, code: "APP_READ_FAILED", reason: String(e).slice(0, 200) } as { ok: false; code: string };
  }
}

/**
 * D-0025 door 1 (F60, P8 delta 6): the app opens only the person's own side chat. A body that asks for another kind of
 * chat, or names people, members or an invite, is refused by name and writes no row: until door 1 is ruled the agent
 * creates no room, joins none and adds no person to a chat.
 */
export function roomBody(body: Record<string, unknown>): { ok: false; code: "CHAT_ROOM_REFUSED"; reason: string } | null {
  const asked = (body.kind !== undefined && body.kind !== "side" ? ["kind"] : []).concat(["people", "members", "invite"].filter((k) => body[k] !== undefined));
  return asked.length ? { ok: false, code: "CHAT_ROOM_REFUSED", reason: `this deploy opens only your own side chat; a chat with other people (${asked.join(", ")}) waits on D-0025 door 1` } : null;
}

/** The checks `POST /app/chats` runs on its body before it opens anything; tested by iterating it. */
export const CHAT_OPEN_GUARDS: ReadonlyArray<(body: Record<string, unknown>) => { ok: false; code: string; reason: string } | null> = [roomBody];

export async function appRoutes(request: Request, url: URL, person: string, dir: AppDirectory | undefined): Promise<Response | null> {
  if (!url.pathname.startsWith("/app/")) return null;
  if (!dir) return json({ code: "NOT_FOUND" }, 404);
  const write = request.method !== "GET";
  if (write && request.headers.get("origin") !== url.origin) return json({ code: "APP_ORIGIN" }, 403);
  // An upload is multipart, so it is answered before the JSON body is read (M24.3).
  const attached = await attachmentRoutes(request, url, person, dir.attachments);
  if (attached) return attached;
  const artifact = await artifactRoutes(request, url, person, dir.artifacts ? (p, c) => (dir.artifacts as NonNullable<AppDirectory["artifacts"]>)(p, c) : undefined);
  if (artifact) return artifact;
  const body = write ? (((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>) : {};
  const answer = (r: unknown, status = 200) => (failed(r) ? json(r, statusOf((r as Refusal).code)) : json(r, status));
  const memory = await memoryRoutes(request, url, person, body, dir.memoryPage);
  if (memory) return memory;

  if (url.pathname === "/app/chats" && request.method === "GET") {
    // The Person says which chats are the person's; each Chat says, for its owner, when it last had something to
    // show (M29.3). A time that could not be read carries its code and no time, never a time of its own.
    const view = await dir.chats(person, { op: "view" });
    if (failed(view) || !view.ok || !view.chats) return answer(view);
    const chats = await Promise.all(view.chats.map(async (c) => {
      const last = await part(() => dir.chatLast(person, c.id));
      return last.ok ? { ...c, lastAt: last.at } : { ...c, lastAt: null, lastCode: last.code };
    }));
    return answer({ ...view, chats });
  }
  if (url.pathname === "/app/chats" && request.method === "POST") {
    for (const guard of CHAT_OPEN_GUARDS) {
      const refused = guard(body);
      if (refused) return json(refused, 400);
    }
    return answer(await dir.chats(person, { op: "open", title: body.title }), 201);
  }
  const chat = /^\/app\/chats\/([^/]+)(?:\/(archive|rename|clear|status))?$/.exec(url.pathname);
  if (chat) {
    const id = chat[1] as string;
    if (!CHAT_ID.test(id)) return json({ code: "CHAT_NOT_FOUND" }, 404);
    if (request.method === "DELETE" && !chat[2]) return answer(await dir.chats(person, { op: "delete", id }));
    if (request.method === "POST" && chat[2] === "archive") return answer(await dir.chats(person, { op: "archive", id, archived: body.archived !== false }));
    if (request.method === "POST" && chat[2] === "rename") return answer(await dir.chats(person, { op: "rename", id, title: body.title }));
    // The composer's /clear and /status (G-02): the `Chat` answers for its owner; the card carries the person's usage display.
    if (chat[2] === "clear" || chat[2] === "status") {
      if (!dir.chatSlash) return json({ ok: false, code: "SLASH_UNAVAILABLE", reason: "this deploy has no slash commands" }, 400);
      if (request.method === "POST" && chat[2] === "clear") return answer(await part(() => (dir.chatSlash as NonNullable<AppDirectory["chatSlash"]>)(person, id, "clear")));
      if (request.method === "GET" && chat[2] === "status") {
        const r = await part(() => (dir.chatSlash as NonNullable<AppDirectory["chatSlash"]>)(person, id, "status"));
        if (failed(r)) return answer(r);
        const pref = dir.usagePref ? await part(() => (dir.usagePref as NonNullable<AppDirectory["usagePref"]>)(person)) : { ok: false };
        return json({ ...(r as object), usage: (pref as { ok?: boolean; usage?: boolean }).ok ? (pref as { usage: boolean }).usage : null });
      }
    }
  }

  if (url.pathname === "/app/approvals" && request.method === "GET") {
    const listed = await dir.chats(person, { op: "view" });
    if (failed(listed) || !("chats" in listed)) return answer(listed);
    const out: Array<CardView & { chatId: string; chatTitle: string }> = [];
    const decided: typeof out = [];
    const unread: Array<{ chatId: string; code: string }> = [];
    // The chats are read together (a person's chats add up: one after another took seconds on staging) and
    // sorted back into the list's order, so the answer is the same as before.
    const read = await Promise.all((listed.chats ?? []).map(async (c) => ({ c, cards: await part(() => dir.cards(person, c.id)) })));
    for (const { c, cards } of read) {
      if (cards === null || failed(cards)) unread.push({ chatId: c.id, code: cards === null ? "CHAT_NOT_FOUND" : (cards as Refusal).code });
      else for (const card of cards as CardView[]) (card.state === "pending" || card.state === "deciding" ? out : decided).push({ ...card, chatId: c.id, chatTitle: c.title });
    }
    // A decided card stays on the page with its outcome in words (M20.1, QYVR-173): the latest few. `now` is the
    // server's clock, so the page says whether a grant has expired, and how long ago a card was decided, by the
    // clock the grant was signed on, never the browser's.
    return json({ ok: true, cards: out, decided: decided.slice(-DECIDED_SHOWN).reverse(), unread, now: dir.now() });
  }

  if (url.pathname === "/app/library" && request.method === "GET") {
    // The person's own files alone (M23.4): memory is the sheet's Profile and skills are the workshop's.
    // Their audio pieces beside them (F72): the Audio section lists the records, never a loose file. Their artifact
    // records (P4, B-P4-11): the record's own listing, pages, apps and audio pieces alike.
    // A deploy that keeps no artifact record says so, so the page never shows its absence as an empty Library.
    const artifacts = { artifacts: dir.artifacts ? await part(() => (dir.artifacts as NonNullable<AppDirectory["artifacts"]>)(person, { op: "list" })) : { ok: false, code: "ARTIFACTS_UNAVAILABLE", reason: "this deploy keeps no artifact record" } };
    return json({ ok: true, files: await part(() => dir.files(person)), ...(dir.audio ? { audio: await part(() => (dir.audio as NonNullable<AppDirectory["audio"]>)(person)) } : {}), ...artifacts });
  }
  // The usage display (G-02): read when the page loads, set by the composer's /usage on|off.
  if (url.pathname === "/app/usage" && (request.method === "GET" || request.method === "POST")) {
    if (!dir.usagePref || !dir.usagePrefSet) return json({ ok: false, code: "PREFERENCES_UNAVAILABLE", reason: "this deploy keeps no chat preferences" }, 400);
    return answer(await part(() => (request.method === "GET" ? (dir.usagePref as NonNullable<AppDirectory["usagePref"]>)(person) : (dir.usagePrefSet as NonNullable<AppDirectory["usagePrefSet"]>)(person, body.on))));
  }
  // Settings > Voice (F72, B-P13-10): the speakers to pick from and the person's own; a pick is their explicit ask.
  if (url.pathname === "/app/speaker" && request.method === "GET") {
    if (!dir.voice) return json({ ok: false, code: "VOICE_UNAVAILABLE", reason: "this deploy keeps no voice record" }, 400);
    const r = await part(() => (dir.voice as NonNullable<AppDirectory["voice"]>)(person));
    return failed(r) ? answer(r) : json({ ...(r as object), speakers: SPEAKERS });
  }
  if (url.pathname === "/app/speaker" && request.method === "POST") {
    if (!dir.voiceSet) return json({ ok: false, code: "VOICE_UNAVAILABLE", reason: "this deploy keeps no voice record" }, 400);
    return answer(await part(() => (dir.voiceSet as NonNullable<AppDirectory["voiceSet"]>)(person, String(body.speaker ?? ""))));
  }

  // One file of the person's home tree. The path is a query value or a body value, never an object id, and
  // the `Person` refuses any path outside the person's `files/` tree, so a route cannot name another's.
  if (url.pathname === "/app/file" && request.method === "GET") {
    const r = await part(() => wholeFile(dir, person, url.searchParams.get("path") ?? ""));
    return answer(r);
  }
  if (url.pathname === "/app/file/link" && request.method === "GET") {
    return answer(await part(() => dir.fileLink(person, url.searchParams.get("path") ?? "", url.searchParams.get("download") === "1")));
  }
  if (url.pathname === "/app/file/raw" && request.method === "GET") {
    // Every download and preview is by a short-lived signed link (M24.3), presented with the session: the
    // session's own `Person` checks the signature, the expiry and the owner, so a link made for anyone else,
    // or none at all, is refused. The Library asks `/app/file/link` for one each time it shows a file.
    if (!url.searchParams.has("sig") && !url.searchParams.has("exp")) return json({ ok: false, code: "LINK_REQUIRED", reason: "open the file from the Library, which asks for a link" }, 403);
    const link = { path: url.searchParams.get("path") ?? "", exp: url.searchParams.get("exp") ?? "", sig: url.searchParams.get("sig") ?? "" };
    const served = await part(() => dir.fileLinked(person, link));
    return servedResponse(served as ServedResult, { download: url.searchParams.get("download") === "1" });
  }
  if (url.pathname === "/app/file/rename" && request.method === "POST") return answer(await part(() => dir.fileRename(person, String(body.path ?? ""), String(body.to ?? ""))));
  if (url.pathname === "/app/file/pin" && request.method === "POST") return answer(await part(() => dir.filePin(person, String(body.path ?? ""), body.pinned !== false)));
  if (url.pathname === "/app/file/delete" && request.method === "POST") return answer(await part(() => dir.fileDelete(person, String(body.path ?? ""))));
  if (url.pathname === "/app/shares" && request.method === "GET") return answer(await part(() => dir.shares(person)));
  // Versions and the trash (F103, D-0028 proposed, built deletable): the session's own `Person` answers for them alone.
  const history = historyRoute(url, request.method, body);
  if (history) return answer(await part(() => dir.fileHistory(person, history)));

  if (url.pathname === "/app/activity" && request.method === "GET") {
    // The person's tasks (F12): the Person says which chats are theirs, each Chat answers its own tasks for its owner,
    // read together and merged newest first. A chat that could not be read is named with its code, never left out.
    const listed = await dir.chats(person, { op: "view" });
    if (failed(listed) || !("chats" in listed)) return answer(listed);
    const read = await Promise.all((listed.chats ?? []).map(async (c) => ({ c, r: await part(() => dir.chatTasks(person, c.id)) })));
    const tasks: TaskRecord[] = [];
    const unread: Array<{ chatId: string; title: string; code: string }> = [];
    for (const { c, r } of read) {
      if (r.ok) tasks.push(...r.tasks);
      else unread.push({ chatId: c.id, title: c.title, code: r.code });
    }
    // A stable sort: two tasks begun on the same tick keep their chat's own order.
    tasks.sort((a, b) => b.startedAt - a.startedAt);
    return json({ ok: true, tasks: tasks.slice(0, TASKS_SHOWN), unread, ...(await jobRuns(dir, person)) });
  }
  const task = /^\/app\/activity\/([^/]+)\/([^/]+)$/.exec(url.pathname);
  if (task && request.method === "GET") {
    const [, chatId, turnId] = task as unknown as [string, string, string];
    if (!CHAT_ID.test(chatId)) return json({ ok: false, code: "CHAT_NOT_FOUND" }, 404);
    if (!CHAT_ID.test(turnId)) return json({ ok: false, code: "TASK_NOT_FOUND" }, 404);
    return answer(await part(() => dir.chatTask(person, chatId, turnId)));
  }
  const stopping = /^\/app\/activity\/([^/]+)\/([^/]+)\/stop$/.exec(url.pathname);
  if (stopping && request.method === "POST") {
    const [, chatId, turnId] = stopping as unknown as [string, string, string];
    if (!CHAT_ID.test(chatId)) return json({ ok: false, code: "CHAT_NOT_FOUND" }, 404);
    if (!CHAT_ID.test(turnId)) return json({ ok: false, code: "TASK_NOT_FOUND" }, 404);
    return answer(await part(() => dir.chatTaskStop(person, chatId, turnId)));
  }

  if (url.pathname === "/app/profile" && request.method === "GET") {
    const [identity, soul, memory] = await Promise.all((["IDENTITY.md", "SOUL.md", "MEMORY.md"] as const).map((f) => part(() => dir.homeFile(person, f))));
    return json({ ok: true, identity, soul, memory });
  }

  if (url.pathname === "/app/jobs" && request.method === "GET") {
    const ids = await dir.jobIds(person);
    if (!ids) return json({ code: "JOBS_NOT_OWNER" }, 403);
    const jobs = [];
    for (const id of ids) {
      const s = await part(() => dir.job(person, id).inspect(person));
      const job = failed(s) ? null : ((s as { job: { status?: JobStatus } | null }).job ?? null);
      // The job's status in the one table's words (M20.1), so the page says what the job tools say.
      const timing = (job as { def?: { timing?: Parameters<typeof nextSlotAfter>[0] } } | null)?.def?.timing;
      const live = job?.status === "active" || job?.status === "blocked";
      // The Reminders tab's grouping and next run, from the job's own schedule (M23.3).
      const title = (job as { def?: { title?: string } } | null)?.def?.title ?? "";
      const kind = timing?.schedule.kind ?? null;
      const nextRun = timing && live ? nextSlotAfter(timing, dir.now?.() ?? Date.now()) : null;
      // Upcoming holds what may still run or waits on the person (B-P7-11): a paused job is listed off, a spent or removed one not at all.
      const listed = !job?.status || job.status === "finished" || job.status === "archived" ? "none" : job.status === "disabled" ? "off" : "upcoming";
      jobs.push(failed(s) ? { id, ok: false, code: (s as Refusal).code } : { id, ok: true, job, words: job?.status ? statusWords(job.status) : "", title, kind, nextRun, listed, runs: worded(s as unknown as Inspected).slice(-RUNS_SHOWN).reverse() });
    }
    return json({ ok: true, jobs });
  }
  const job = /^\/app\/jobs\/([^/]+)$/.exec(url.pathname);
  if (job && request.method === "POST") {
    const id = job[1] as string;
    if (!JOB_ID.test(id)) return json({ code: "JOB_ID_INVALID" }, 400);
    const stub = dir.job(person, id);
    const action = body.action;
    const r = action === "run" ? await stub.runNow(person) : action === "enable" ? await stub.enable(person) : action === "disable" ? await stub.disable(person) : action === "remove" ? await stub.remove(person) : { ok: false as const, code: "JOB_ACTION_INVALID", reason: "run, enable, disable or remove" };
    return answer(r);
  }

  if (url.pathname === "/app/loops" && request.method === "GET") return answer(await dir.loops(person));
  // The Goals tab (P17, B-P17-11): both active lists and Completed goals in one read, a record's details, and the
  // person's own tick, rename and delete. A tick is the person's (delta 9): no reason is asked, and the store records it.
  if (url.pathname === "/app/goals" || GOAL_PATH.test(url.pathname)) {
    const goals = dir.goals;
    if (!goals) return json({ ok: false, code: "GOALS_UNAVAILABLE", reason: "this deploy keeps no goals" }, 400);
    const call = (c: GoalCall) => part(() => goals(person, c));
    if (url.pathname === "/app/goals" && request.method === "GET") {
      const lists = await Promise.all([call({ op: "list", kind: "tracked" }), call({ op: "list", kind: "goal" }), call({ op: "list", kind: "tracked", status: "completed" }), call({ op: "list", kind: "goal", status: "completed" })]);
      const bad = lists.find(failed);
      if (bad) return answer(bad);
      const [tracking, active, doneT, doneG] = lists.map((r) => (r as { records: GoalRecord[] }).records.map(goalItem));
      const completed = [...(doneT ?? []), ...(doneG ?? [])].sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
      return json({ ok: true, tracking, goals: active, completed });
    }
    const [, id, act] = GOAL_PATH.exec(url.pathname) ?? [];
    if (id && !act && request.method === "GET") return answer(await call({ op: "get", id }));
    if (id && act === "status" && request.method === "POST") return answer(await call({ op: "status", id, status: body.status as never }));
    if (id && act === "rename" && request.method === "POST") return answer(await call({ op: "rename", id, title: String(body.title ?? "") }));
    if (id && act === "delete" && request.method === "POST") return answer(await call({ op: "delete", id }));
  }
  const fed = await feedRoutes(request, url, body, dir.feed ? (c) => part(() => (dir.feed as NonNullable<AppDirectory["feed"]>)(person, c)) as Promise<FeedResult> : undefined);
  if (fed) return fed;
  const reads = await connectorRoutes(request, url, person, dir);
  if (reads) return reads;

  if (url.pathname === "/app/loops" && request.method === "POST") return answer(await dir.setLoop(person, body.loop, { enabled: body.enabled, budget: body.budget }));
  return json({ code: "NOT_FOUND" }, 404);
}
