// A tool that threw with no stable code, as one error line a log reader can count. A refusal names its code
// (`CODE: reason`) and is the tool working; a throw without one is a fault in the tool or its store. The model
// is told and the turn, the approval or the job run goes on, so the line is what marks it in the logs.
// Every place that catches a tool's throw calls this once: the loop's tool (`toAgentTool`), an approved
// action from the outbox (`ToolSession.perform`) and a scheduled job's read (`jobLoop`).
import { parseCode } from "./code.ts";
import { errorName, log } from "./log.ts";

/** Logs `err` from `tool` when its message has no stable code. The message stays out (M15.3); a store's own code in it is kept. */
export function logToolFault(tool: string, err: unknown): void {
  const message = err instanceof Error ? err.message : String(err);
  if (parseCode(message).code !== null) return;
  log("tool.failed", { tool, error: errorName(err), cause: /\bSQLITE_[A-Z_]+\b/.exec(message)?.[0] }, "error");
}

/**
 * Logs a fault that `site` caught and refused under its own `code` (the `*_UNAVAILABLE` codes, `SPILL_UNAVAILABLE`):
 * the refusal tells the person or the caller, and this line is what a log reader counts. `site` tells apart the
 * catches that share a code. Call it once per fault, where it is caught; a caller that receives the code does not
 * log it again.
 */
export function logCaughtFault(site: string, code: string, err: unknown): void {
  const message = err instanceof Error ? err.message : String(err);
  log("fault.caught", { site, code, error: errorName(err), cause: /\bSQLITE_[A-Z_]+\b/.exec(message)?.[0] }, "error");
}
