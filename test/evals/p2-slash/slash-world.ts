// The world the slash-command tasks read (G-02, T-P2-16 to T-P2-22): P2's world, with the shipped page drawn over
// Sam's real chat. Pure, like `world.ts`: no import of the agent's sources, so a task module loads under plain Node
// (the version-hash script) and under the root tsconfig.
import type { Frame, P2World } from "../p2-loop/world.ts";

/** One thing drawn in the thread: its kind (`you`, `agent`, `note`, `status`, ...), its words, and the code on it. */
export interface Shown {
  kind: string;
  text: string;
  code: string;
}

/** The command list as drawn: open or not, what the message box says of it, the active option and the options' labels. */
export interface Menu {
  open: boolean;
  expanded: string;
  active: string | null;
  options: string[];
}

/** What was there after one turn, by the turn's `as` name (a prompt is `prompt` unless it names one). */
export interface SlashSeen {
  after: string;
  menu: Menu;
  thread: Shown[];
  /** How many frames the page had sent on its socket. */
  sent: number;
  /** Stored transcript rows and model requests so far. */
  rows: number;
  requests: number;
  composer: string;
  /** The token lines drawn under replies. */
  lines: number;
  /** The status card's rows, label and value, or null when none is drawn. */
  card: Array<[string, string]> | null;
}

export interface SlashWorld extends P2World {
  seen(): SlashSeen[];
  /** Every frame Sam's page sent on its socket, in order. */
  sent(): Frame[];
  thread(): Shown[];
  compactions(): Array<{ trigger: string; status: string }>;
  /** Sam's usage display as her `Person` holds it. */
  usagePref(): boolean;
  /** The agent panel: open or not, and the tab it shows. */
  panel(): { open: boolean; tab: string | null };
  /** The thread scroller's position: 0 is the newest message (a column-reverse scroller). */
  scrollTop(): number;
  /** The status card's rows, label and value, or null when none is drawn. */
  card(): Array<[string, string]> | null;
  usageLines(): string[];
  /** The page's calls to the routes the commands use, `METHOD path`, the chat's id as `<chat>`. */
  calls(): string[];
}

export const SEVEN = ["/status", "/compact", "/clear", "/usage", "/stop", "/latest", "/activity"];
/** A message that is a command and nothing else; one that only names a command is the person's words (B-P2-14). */
const NAMES = /^\s*\/(status|compact|clear|usage(\s+(on|off))?|stop|latest|activity)\s*$/;

/** What was there after the turn named `as`; the last such when it ran more than once. */
export const at = (w: SlashWorld, as: string): SlashSeen | undefined => w.seen().findLast((s) => s.after === as);
/** The last note drawn after the turn named `as`. */
export const noteAt = (w: SlashWorld, as: string): Shown | undefined => at(w, as)?.thread.findLast((t) => t.kind === "note");
/** A command that went to the agent as a message: a send frame with its words, or a request carrying them as the person's. */
export const commandSent = (w: SlashWorld): boolean =>
  w.sent().some((f) => f.type === "send" && NAMES.test(String(f.text ?? ""))) || w.requests().some((r) => r.messages.some((m) => m.role === "user" && NAMES.test(m.text)));
/** The person's and the agent's messages as drawn after `as`. */
export const messagesAt = (w: SlashWorld, as: string): string[] => (at(w, as)?.thread ?? []).filter((t) => t.kind === "you" || t.kind === "agent").map((t) => `${t.kind}:${t.text}`);
