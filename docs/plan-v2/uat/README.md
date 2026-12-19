# UAT packets

A cluster is Locked (level 3, `docs/loop/README.md`) when, beyond Equivalent, its tasks run in CI, its minefields are
planted, and a UAT packet sets Muse and fletch side by side, clause by clause, each side played in a real browser.
One file per cluster here, named as its contract is (`P1-reactions.md`); the captures stay in the private
`kltdwrds/fletch-evidence` under the cluster's evidence folder, lower case (`p1-reactions/uat/`, D-0035), and are
linked, never pasted.

## How a packet is made

1. **Script the steps from the contract.** One or more asks per clause, each with the observable it checks: a
   reaction drawn, a reply or none, a row, a control's role and name. Keep the asks apart from every tier-2 task's
   prompt, so the UAT teaches the model nothing an eval grades, and make none that reaches a real person.
2. **Muse side.** In the orb browser profile that holds Kyle's Muse sign-in (`docs/runbooks/amp-cloud-loop.md`), one throwaway side chat, at 1280 x 800
   and 390 x 844. Read the surface by role and accessible name, not by pixels; read rows with one read-only query
   where Muse offers one. Send, share, buy and publish nothing; delete the chat afterwards and say so in the answers.
   Every capture goes through `pnpm redact` and only then to `fletch-evidence:<cluster>/uat/muse/`, with an
   `answers.md` that lists each ask, what the surface showed and the capture it is in.
3. **fletch side.** A `uat-browser.test.ts` in the cluster's `test/evals/` folder plays the same steps as a person on
   the shipped page in hermetic Chromium (the chat socket is the person's real Chat; the model is the scripted fake),
   and asserts each clause's observable, so the packet's fletch column is held on every pull request. With
   `<CLUSTER>_UAT_OUT=<dir>` it writes a screenshot per step and a JSON of what each step read; those go to
   `fletch-evidence:<cluster>/uat/fletch/`. Like every file under `test/evals/`, it freezes once merged (a later edit
   is a gate change: a second check by another thread, then the label, D-0045), so find its chips and controls by role and accessible name, not by class. The model's own judgement is the tier-2 tasks', named in the packet.
4. **The packet.** A table with one row per clause: Muse (what was seen, its capture), fletch (the same, its capture
   and the test that holds it), and a verdict: same, same under a named delta, or different. A clause with nothing
   on the page (an envelope, a load, a row only the store holds) still gets a row: the task that holds it and the
   verdict "not on the page"; one whose page matches but whose model judgement waits on a slot run says "same on the
   page" and names the run. A clause the UAT shows Muse has changed is corrected in the contract in the same PR,
   with its task, and so is every other cluster's clause or task that leaned on the old behaviour (a task file that
   is frozen is marked `stale:` in its contract block until a gate-change fixes it). A Muse change fletch adopts
   is that corrected clause and its task, with a line in `docs/decisions/log.md`; one fletch holds is a numbered delta
   in the contract and a log line. The level is read from the generated scorecard once it exists; until then the
   packet's verdict paragraph states it against the levels table in `docs/loop/README.md`, and the PR that moves a
   level updates its row under `docs/plan-v2/SCORECARD.md`'s Current levels (a stopgap, `docs/decisions/log.md` of 2026-12-11).

## What a packet holds

`docs/plan-v2/uat/P1-reactions.md` is the model. Its frozen `uat-browser.test.ts` predates two rules above: it
reuses T-P1-02's count as an ask and finds some controls by class. Follow the rules, not that file's selectors or
asks. In order:

- **The verdict**, in one or two sentences: does the cluster match Muse, and what was adopted or held; then what
  level 3 still waits on, if anything.
- **How it was played**: the date, both sides' browsers and widths, that the Muse chat was deleted, and the links to
  `answers.md` and the captures.
- **Clause by clause**: the table above.
- **Gaps** and **Waivers asked**: everything a person could notice that is no clause, each sorted into one list. A gap
  is where fletch does less or worse than Muse and could match it with nothing on Kyle's list (wording, placement, a
  missing control or label); it is fletch's to close. A waiver is where fletch differs on purpose (a contract delta, a
  decision record, Kyle's door, or a choice that is arguably better), cites its basis and has a line in
  `docs/loop/KYLE.md` for Kyle to accept or reverse. A gap of fletch's own that is no difference from Muse goes under
  Gaps, marked as fletch's own.
- **What holds it**: the tasks under vitest, the tier-2 tasks and where they run, the planted tests, and any task
  that is stale or pinned as a defect, with the PR that fixes it.

The contract's header points to the packet. When tier-2 runs on a slot still wait, `docs/loop/KYLE.md` names the run
and what it unblocks.
