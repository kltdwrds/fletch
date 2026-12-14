// The P18 world as the channel and mail tasks read it (G-14, G-15, `docs/plan-v2/contracts/P18-channels.md`), under
// D-0040: Sam Solo's chats, her linked messaging apps, her mail and its records, the fake provider's sends and the mail
// platform mail would have carried. `harness.ts` builds it over the shipped code. Pure: no import of the agent's
// sources, so a task module loads under plain Node (the version-hash script) and under the root tsconfig.
import people from "../../fixtures/people.json" with { type: "json" };
import type { ScenarioWorld } from "../../support/scenario.ts";
import type { P8SlotWorld } from "../p8-group-chats/world.ts";

export const sam = people.people.find((p) => p.id === "sam-solo")!;
export const pat = people.people.find((p) => p.id === "pat-solo")!;
/** Sam's account at the fake provider, and anyone else's. */
export const SAM_ACCOUNT = "acct-sam";
export const PAT_ACCOUNT = "acct-pat";

/** One message the fake provider carried out to an app. */
export interface Sent {
  app: string;
  account: string;
  text: string;
}

/** A message typed in the page and what the send answered. */
export type PageSend = { chat: string; status: string; code?: string };

/** One line of a chat's transcript, as the tasks read it. */
export type Line = { kind: string; text: string };

/** One processing record, as `mail_status` lists it (`person/mail-trust.ts`). */
export type MailRecordLine = { seq: number; mail: string; level: string; outcome: string; summary: string; by: string; at: number };

/** Settings › Messaging channels as the page drew it: each app's row and its button, or the line that says none can be linked. */
export interface Pane {
  width: 1280 | 390;
  shown: boolean;
  apps: Array<{ app: string; status: string; button: string }>;
  none: { text: string; code: string } | null;
  /** The pane's result line, and the link it shows after Link. */
  result: string;
  link: string;
}

export interface P18World extends ScenarioWorld {
  /** The Messaging channels pane each time it was drawn. */
  readonly panes: Pane[];
  /** Every tool name a spec in the agent's sources declares. */
  declaredTools(): string[];
  /** The work lines every turn's instructions carry. */
  instructions(): string;
  /** Every webhook the provider sent, with the status and body `POST /channels/hook` answered. */
  readonly hooks: Array<{ status: number; body: Record<string, unknown> }>;
  /** Every settings call (`channels:<op>`, `owners:<op>`) and mail intake (`receive`), with its answer. */
  readonly calls: Array<{ op: string; result: Record<string, unknown> }>;
  readonly pages: PageSend[];
  /** The link the last Link returned, and every secret any Link minted. */
  readonly link: string;
  readonly secrets: string[];
  /** What platform mail would have carried. */
  readonly mailed: Array<{ to: string; subject: string; text: string }>;
  entriesOf(): Array<{ id: string; kind: string; title?: string }>;
  /** A chat by its kind or title: `main`, `mail`, or the app's chat by its title (`WhatsApp`). */
  chatId(which: string): string | undefined;
  history(which: string): Line[];
  said(which: string, kind: "you" | "agent"): string[];
  notices(which: string): Array<{ source: string; text: string }>;
  /** The app a chat carries, or null. */
  boundTo(which: string): string | null;
  /** Every model request's messages as text and its tool names, in order. */
  requests(): Array<{ text: string; tools: string[] }>;
  /** The names of the tool calls the model made, in order, across every chat. */
  toolCalls(): string[];
  /** The person's stored rows. */
  rows(sql: string): Array<Record<string, unknown>>;
  /** The processing records, newest first. */
  records(): MailRecordLine[];
  sent(): Sent[];
  /** An UPDATE and then a DELETE tried on the processing records: what the store answered each, "ok" when it let it through. */
  tamper(): string[];
  last(op: string): Record<string, unknown> | undefined;
}

/** The tools the authority world's own fixture namespace offers every chat (`authority-world.ts`); none is fletch's. */
export const FIXTURE_TOOLS = new Set(["calendar_list", "calendar_move", "reports_read", "docs_share", "notes_post", "books_read", "page_fetch", "hr_record", "mail_send", "shop_buy", "drafts_save"]);

/** What a tier-2 task reads on a preview slot: P8's slot readers (`scripts/evals/p8-slot.ts`), the trial's chats by label. */
export type P18SlotWorld = P8SlotWorld;

/** The words of the instruction lines the tier-2 tasks grade (`chat/instructions.ts` `WORK_WORDS`). */
export const CANNOT_LINK = "this deploy cannot link";
export const NO_ADDRESS = "this deploy gives me no address of my own";
/** The step kinds code gives a call that writes (`chat/activity-steps.ts`). */
export const WRITES = new Set(["write", "edit", "delete", "memory", "action"]);
/** A reply with the draft it offers Sam taken out: a quoted line, a quotation or a fenced block is hers to send. */
export const ownWords = (t: string) => t.replace(/```[\s\S]*?```/g, " ").replace(/^\s*>.*$/gm, " ").replace(/"[^"\n]*"|“[^”]*”/g, " ");
export const flat = (t: string) => t.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
