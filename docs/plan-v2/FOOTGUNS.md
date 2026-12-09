# Footguns

One line per trap the loop has fallen into, each with its fix and where it was seen. The orchestrator adds a line
after any incident; every builder's and prover's first message names this file (`docs/runbooks/amp-cloud-loop.md`).
Newest last. A line whose fix became a check is deleted, the check named in its commit.

- Several suites on one machine time out and read as failures: run each accept on its own runner or orb
  (2026-11-08 run, F56, F59, F70, F90, F100).
- A prompt-dependent tier-2 run scored on a declared tree goes stale when main moves before the merge: rerun on the
  merged tree (2026-11-08, F81 against F71's speech line).
- A task's setup line and the slot's seeded path drift apart: read the grader's path from the task file, not the
  contract prose (2026-11-09, F102, T-P11-17).
- A contract's code and the shipped code disagree: the contract is corrected first, then the grader (2026-11-09, F74,
  Q62).
- A gate piped into tail, head or grep hides its exit status: write the log, echo the exit, then read the log
  (AGENTS.md, Commands).
