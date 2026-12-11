// The owner's memory page (D-0043, P6 B-P6-08): opened from the MEMORY card, under MEMORY.md's lines, what the agent
// remembers from the chats, the daily lines, newest day first, each with its citation and a Forget control. Forget is
// two steps, as Muse's is: the first asks the owner's `Person` for a plan (`POST /app/memory/forget`) and changes
// nothing, then the page says in words what will go and what will still hold the words, with Forget it and Keep it;
// only Forget it confirms (`POST /app/memory/forget/confirm`). The routes take the person from the session, so the page
// decides nothing. A part that could not be read, or a step that was refused, says so with its code on the node.
//
// The script runs inside the panel's (PANEL_SCRIPT interpolates it): it shares `$`, `el`, `post`, `getJson`, `coded`
// and `couldNot`. Text is always set as text.

/** The memory page's words, one table, so a test can walk them for a code shown as words. */
export const MEMORY_PAGE_TEXT = {
  region: "What your agent remembers",
  title: "From your chats",
  about: "Each line your agent saved from a chat, the newest day first. Forget one to remove it from memory.",
  empty: "Nothing saved from your chats yet.",
  more: "Older lines are not listed here; search finds them.",
  forget: "Forget",
  planning: "Finding every copy in memory…",
  planTitle: "Forget this?",
  willGo: "This goes from memory: the line, which will read [forgotten], {claims}and its search entries.",
  claim: ["", "one fact drawn from it, ", "{n} facts drawn from it, "],
  holders: "These other lines still hold its words, and stay as they are: {list}. Search will still find them there.",
  producers: "These still quote it and stay as they are: {list}.",
  unchecked: "Could not check {list}, so they may still quote it.",
  stays: "The chat where you said it keeps your words; a forget never changes a chat.",
  confirm: "Forget it",
  keep: "Keep it",
  done: "Forgotten. The line now reads [forgotten], and search no longer finds it.",
  doneHeld: "Forgotten. The line now reads [forgotten]; search still finds its words in {list}.",
  refused: "Not forgotten: {reason}",
};

export const MEMORY_PAGE_CSS = `
#memory-page { margin-top: 20px; display: flex; flex-direction: column; gap: 8px; }
#memory-page h3 { margin: 8px 0 0; font: 600 14px/20px var(--font-sans); color: var(--text-secondary); }
#memory-page .mem-row { display: flex; align-items: flex-start; gap: 8px; padding: 6px 0; border-top: 1px solid var(--fill-divider); }
#memory-page .mem-row p { flex: 1; min-width: 0; margin: 0; overflow-wrap: anywhere; }
#memory-page .mem-row code { display: block; color: var(--text-secondary); font-size: 12px; }
#memory-page .mem-row .qf-btn { flex-shrink: 0; }
#memory-plan { padding: 12px; border-radius: var(--radius-16); background: var(--fill-secondary-elevated); display: flex; flex-direction: column; gap: 8px; }
#memory-plan p { margin: 0; }
#memory-plan .acts { display: flex; gap: 8px; flex-wrap: wrap; }
`;

/** Under the file's lines in the panel's file dialog; shown only when the file is MEMORY.md. */
export const MEMORY_PAGE_MARKUP = `<section id="memory-page" role="region" aria-label="${MEMORY_PAGE_TEXT.region}" hidden>
  <h3>${MEMORY_PAGE_TEXT.title}</h3><p class="panel-note">${MEMORY_PAGE_TEXT.about}</p>
  <div id="memory-plan" role="group" aria-label="${MEMORY_PAGE_TEXT.planTitle}" hidden></div>
  <p id="memory-note" class="panel-note" role="status"></p>
  <div id="memory-days"></div>
</section>`;

export const MEMORY_PAGE_SCRIPT = `const MEMP = ${JSON.stringify(MEMORY_PAGE_TEXT)};
const memFill = (s, o) => s.replace(/\\{(\\w+)\\}/g, (_, k) => String(o[k]));
// Draws the remembered lines, or hides the section for any file but MEMORY.md.
async function memoryPage(shown) {
  $("memory-page").hidden = !shown; $("memory-plan").hidden = true; $("memory-plan").replaceChildren();
  if (!shown) return;
  const note = $("memory-note"), box = $("memory-days"); box.replaceChildren(); coded(note, PANEL.reading, "");
  let v;
  try { v = await getJson("/app/memory"); } catch (e) { couldNot(note, "what your agent remembers", e); return; }
  coded(note, v.days.length ? (v.more ? MEMP.more : "") : MEMP.empty, "");
  for (const d of v.days) {
    box.append(el("h3", d.date));
    for (const l of d.lines) {
      const row = el("div"); row.className = "mem-row";
      const p = el("p", l.text); p.append(el("code", l.citation)); row.append(p);
      if (l.text !== "[forgotten]") {
        const b = el("button", MEMP.forget); b.className = "qf-btn qf-btn--secondary"; b.setAttribute("aria-label", MEMP.forget + ": " + l.text);
        b.onclick = () => memoryPlan(l); row.append(b);
      }
      box.append(row);
    }
  }
}
// The first step: a plan, nothing removed. The plan is said in words; only Forget it confirms it.
async function memoryPlan(l) {
  const plan = $("memory-plan"), note = $("memory-note");
  plan.hidden = true; plan.replaceChildren(); coded(note, MEMP.planning, "");
  const r = await post("/app/memory/forget", { lines: [l.citation] });
  const b = await r.json().catch(() => ({ ok: false, code: "BAD_ANSWER" }));
  if (!r.ok || !b.ok) { coded(note, memFill(MEMP.refused, { reason: b.reason || b.code || "HTTP_" + r.status }), b.code); return; }
  coded(note, "", "");
  const n = b.claims.length, facts = memFill(MEMP.claim[Math.min(n, 2)], { n }), held = (b.holders || []).join(", ");
  plan.append(el("p", l.text), el("p", memFill(MEMP.willGo, { claims: facts })));
  if (b.rederives.length) plan.append(el("p", memFill(MEMP.producers, { list: b.rederives.map((x) => x.kind + " " + x.id).join(", ") })));
  if (b.unchecked.length) plan.append(el("p", memFill(MEMP.unchecked, { list: b.unchecked.map((x) => x.source).join(", ") })));
  if (held) plan.append(el("p", memFill(MEMP.holders, { list: held })));
  plan.append(el("p", MEMP.stays));
  const acts = el("div"); acts.className = "acts";
  const yes = el("button", MEMP.confirm); yes.className = "qf-btn qf-btn--destructive";
  const no = el("button", MEMP.keep); no.className = "qf-btn qf-btn--secondary";
  no.onclick = () => { plan.hidden = true; plan.replaceChildren(); };
  yes.onclick = async () => {
    yes.disabled = no.disabled = true;
    const c = await post("/app/memory/forget/confirm", { planId: b.planId });
    const cb = await c.json().catch(() => ({ ok: false, code: "BAD_ANSWER" }));
    if (!c.ok || !cb.ok) { yes.disabled = no.disabled = false; coded(note, memFill(MEMP.refused, { reason: cb.reason || cb.code || "HTTP_" + c.status }), cb.code); return; }
    await memoryPage(true);
    coded($("memory-note"), held ? memFill(MEMP.doneHeld, { list: held }) : MEMP.done, "");
  };
  acts.append(yes, no); plan.append(acts); plan.hidden = false;
}`;
