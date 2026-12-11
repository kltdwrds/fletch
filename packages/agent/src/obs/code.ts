// The one reader of a refusal's message, `CODE: reason` (AGENTS.md, "Branch on codes"). A tool's throw, a model
// adapter's error and a browser port's failure all carry it, and every place that branches on the code reads it
// here, so two readers cannot disagree on a message like `CODE:reason` or `Protocol error: detail`.

const HEAD = /^([A-Z][A-Z0-9_]{1,60}):/;

/** The stable code at the head of `message` and the reason after it; with no code, `code` is null and the whole message is the reason. */
export function parseCode(message: string | undefined): { code: string | null; reason: string } {
  const text = (message ?? "").trimStart();
  const head = HEAD.exec(text);
  return head ? { code: head[1] as string, reason: text.slice(head[0].length).trim() } : { code: null, reason: text.trim() };
}
