---
id: D-0042
title: The agent talks with a company's own agent and calls a business only through a provider Kyle names; until then every deploy refuses both by name, and the rules are built on fletch's side
status: proposed
door: one-way
decided: 2026-12-11
decider: agent
kyle: outside, money, contract
confirmation: test/m0/p19-contract.test.ts
review-by: 2027-03-11
revisit-when: Kyle names a company-agent protocol or a calling provider, rules on `company_agents` or `calls` as a HostFeature in @qyvr/host, or sets a spend cap for calls
---
Ruling: fletch builds P19's rules on its own side (a conversation starts only from the person's request in their own
chat, behind one card naming the company, the goal and the facts it may share, which never becomes a lasting grant; only
the chat that opened it sends follow-ups, in the person's own turn; a message that shares something new or commits the
person waits for their typed word; ending sends nothing and cancels no order) and every deploy refuses the transports
with `HOST_COMPANY_AGENTS_UNAVAILABLE` and `HOST_CALLS_UNAVAILABLE` until Kyle opens them — because a conversation with
a company and a call to a business both reach people outside the deploy, a call costs money per minute, and a new
`HostFeature` is a published contract (`docs/loop/KYLE.md` items 1, 3 and 4) — if wrong, the record is rejected and
P19's code stays dormant behind its refusals, with nothing to undo on a deploy.

## Context

The Muse survey of 2026-12-10 found two ways Muse contacts businesses for the person that no contract covered: a
conversation with a company's own agent through the Poppy protocol (G-21), and calls to US businesses (G-22), with the
push rules beside them. S-P19-01 and S-P19-02 asked Muse how both work, ask only
(`docs/plan-v2/contracts/P19-business-contact.md`). Muse's account has no phone tools, and no fletch deploy has a
company-agent transport or a calling provider.

## Options

- **Proposed:** the rules in the agent, graded against a fake transport; the transports behind refusals by name.
- Rejected: a company conversation through the agent's own browser on the company's site chat (a site chat is outside
  reach with no card that names the facts shared, and P10's read lane submits no form).
- Rejected: calls through a paired phone's dial command (fletch pairs no devices, P9; the person's own number dialling
  is still outside reach).

## Consequences

`@qyvr/host` is not changed: the agent writes the two refusals in the host's code shape and KYLE.md asks for the
features. Push to the person's own devices is not a door: it is P5's channel and its rules ship in full.
