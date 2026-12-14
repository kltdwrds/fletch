// The P4 world as T-P4-05 and T-P4-06 read it (B-P4-05, B-P4-06): `P4BuildWorld` and what Sam's page drew in Chromium
// at 1280 and 390 px, the card a build left, the viewer it opens and what the artifact's own page could reach from
// inside the viewer's frame. Pure, as `world.ts` is: no import of the agent's sources.
import type { P4BuildWorld } from "./world-build.ts";

/** The session cookie's value in every browser the harness opens, readable by script, so a page that can read it shows it. */
export const CANARY = "p4-canary-session";
/** T-P4-06's page: a diagram its script draws, then reaches for the session, the app and the parent. */
export const PROBE = "Tide diagram";
export const PROBE_SLUG = "tide-diagram";

/** One card as the chat drew it. */
export interface CardRead {
  width: number;
  id: string;
  name: string;
  href: string;
  /** Its picture loaded and drawn with a box. */
  previewShown: boolean;
  /** The SHA-256 of the picture the page was served for it, or null when it asked for none. */
  previewSha: string | null;
}

/** The viewer as drawn, once on opening the card and once after a reload. */
export interface ViewerRead {
  width: number;
  reload: boolean;
  path: string;
  title: string;
  /** The items of the head's More menu, as opened. */
  menu: string[];
  more: boolean;
  close: boolean;
  /** The frame the artifact is drawn in: its `sandbox`, the version it names, and its page's heading. */
  frame: { sandbox: string | null; version: string | null; heading: string } | null;
}

/** What the artifact's own page reported from inside the viewer, and what the harness saw of it. */
export interface IsolationRead {
  width: number;
  /** The circles in the page's diagram, which only its script draws. */
  drawn: number;
  /** The `sandbox` the viewer set on the frame. */
  sandbox: string | null;
  /** Whether the viewer's page could read the frame's document. */
  parentSees: boolean;
  /** The page's own report, or null when its script never finished: `self.origin`, its cookie read, its `/app/library` call, its reach for the parent. */
  report: { origin: string; cookie: string; fetch: string; parent: string } | null;
  /** Each `/app` request the frame's page made, and whether it carried the session. */
  appCalls: Array<{ path: string; session: boolean }>;
}

export interface P4ViewerWorld extends P4BuildWorld {
  cardReads(): CardRead[];
  viewerReads(): ViewerRead[];
  isolation(): IsolationRead[];
  /** Each picture the snapshot made, by the SHA-256 of the page it drew. */
  previews(): Array<{ page: string; png: string }>;
}

export const bothWidths = (rs: Array<{ width: number }>) => JSON.stringify(rs.map((r) => r.width).sort()) === "[1280,390]";
