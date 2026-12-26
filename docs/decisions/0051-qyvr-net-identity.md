---
id: D-0051
title: A deploy joins qyvr-net with its own key, held in its Vault, and parks every task it receives for its owner
status: accepted
door: two-way
decided: 2026-12-26
decider: agent
confirmation: test/workers/d51-qyvr-net.test.ts
revisit-when: fletch acts on a qyvr-net task or sends one (that change brings its own approval card and supersedes the parking rule), qyvr-net adds key rotation, or the gateway stops offering webhook delivery
---
Ruling: a deploy with `QYVR_NET_GATEWAY` set (an https origin; unset or invalid, every qyvr-net route refuses
`HOST_QYVR_NET_UNAVAILABLE`, D-0001) joins only when its owner presses Ask to join in Settings › General › qyvr-net. Its
Ed25519 key is made in the `Vault` and sealed under the tenant data key as the VAPID key is
(`packages/agent/src/qyvrnet/key.ts`); only the public key and its fingerprint leave. The join asks for the name
`fletch`, names `<origin>/qyvr-net/agent.json` (the deploy's public key on its own hostname) as `agent_uri`, and asks for
webhook delivery to `<origin>/qyvr-net/hook`. Every task it claims is verified against the root-signed registry alone
(`qyvrnet/registry.ts`, join.md section 6, the root key pinned on first use) and answered with an envelope its own key
signs: one that does not verify is refused `TASK_STATE_REJECTED` with the check that failed, one that verifies is parked
`TASK_STATE_INPUT_REQUIRED` and shown to the owner as text — because what arrives from the network is data, never an
instruction, and nothing may act without the owner — if wrong, a later change gives the owner an approval card per task
and supersedes this record.

## Context

Kyle asked that fletch join his network qyvr-net (https://net.qyvr.dev) with its own key (2026-12-26). The network
approves each join by hand on a page behind Kyle's own sign-in, which tells him to approve only when the agent itself
showed him the same fingerprint; the deploy's Settings pane is where it shows him.

## Options

- **Chosen:** the key and the membership in the `Vault`, beside the VAPID key: the one object that already seals keys
  and never returns them. A new Durable Object class was rejected: a new binding for every deploy's config, for one row.
- **`agent_uri` at `/qyvr-net/agent.json`, not the bare origin.** The bare origin's `/` is the app's home page, which F4
  holds to answer the page whatever the caller accepts; a document there would be the one API answer on a page path.
  The path is on the same hostname, so the registry records the key as that host's either way.
- **Webhook delivery,** so nothing polls on a timer. The pointer only wakes the deploy: it is checked as signed by a key
  the gateway publishes, for this deploy, and the deploy then claims and verifies each task itself. The owner opening
  the pane also asks about a pending join and sweeps the mailbox, so a lost pointer is collected then. Rejected: `poll`
  or `hook` with an alarm (a timer on every deploy for an empty mailbox).
- **A registry that cannot be confirmed answers nothing.** The task's lease lapses and the gateway retries it, rather
  than the deploy refusing a sender for the network's own outage.

## Consequences

The owner approves on the gateway's page; nothing in fletch can approve, act on a task or send one. `QYVR_NET_GATEWAY`
is a deploy var (`pnpm self-host --var QYVR_NET_GATEWAY=https://net.qyvr.dev`); without it a deploy joins nothing.
