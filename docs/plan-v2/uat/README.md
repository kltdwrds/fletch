# UAT packets

A cluster is Locked (level 3, `docs/loop/README.md`) when, beyond Equivalent, its tasks run in CI, its minefields are
planted, and a UAT packet sets Muse and fletch side by side, clause by clause, each side played in a real browser.
One file per cluster here, `<cluster>.md`; the captures stay in the private `kltdwrds/fletch-evidence` under
`<cluster>/uat/` (D-0035) and are linked, never pasted.

## How a packet is made

1. **Script the steps from the contract.** One or more asks per clause, each with the observable it checks: a
   reaction drawn, a reply or none, a row, a control's role and name. Asks that teach the agent nothing an eval
   grades, and none that reach a real person.
2. **Muse side.** In the orb browser profile that holds Kyle's Muse sign-in, one throwaway side chat, at 1280 x 800
   and 390 x 844. Read the surface by role and accessible name, not by pixels; read rows with one read-only query
   where Muse offers one. Send, share, buy and publish nothing; delete the chat afterwards and say so in the answers.
   Every capture goes through `pnpm redact` and only then to `fletch-evidence:<cluster>/uat/muse/`, with an
   `answers.md` that lists each ask, what the surface showed and the capture it is in.
3. **fletch side.** A `uat-browser.test.ts` in the cluster's `test/evals/` folder plays the same steps as a person on
   the shipped page in hermetic Chromium (the chat socket is the person's real Chat; the model is the scripted fake),
   and asserts each clause's observable, so the packet's fletch column is held on every pull request. With
   `<CLUSTER>_UAT_OUT=<dir>` it writes a screenshot per step and a JSON of what each step read; those go to
   `fletch-evidence:<cluster>/uat/fletch/`. The model's own judgement is the tier-2 tasks', named in the packet.
4. **The packet.** A table with one row per clause: Muse (what was seen, its capture), fletch (the same, its capture
   and the test that holds it), and a verdict: same, same under a named delta, or different. A clause the UAT shows
   Muse has changed is corrected in the contract in the same PR, with its task.
