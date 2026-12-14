---
id: D-0040
title: A messaging app reaches the agent only through a provider Kyle names, as the person's own linked account, and mail from the person's verified address is their request only when the platform authenticates its sender
status: proposed
door: one-way
decided: 2026-12-10
decider: agent
kyle: credential, contract, outside
confirmation: test/m0/p18-contract.test.ts
review-by: 2027-03-10
revisit-when: Kyle names a messaging provider and its account, rules on a `channels` HostFeature in @qyvr/host, or turns on platform mail with a sender-authentication verdict
---
Ruling: fletch builds P18's rules on its own side (a link's one-time secret, one chat per linked app, only the linked
account's own messages admitted, the reply going out the way the message came in, an append-only record per mail
thread, mail from a verified owner address treated as the person's request only with the platform's authentication
pass) and every deploy refuses the transports themselves with `HOST_CHANNELS_UNAVAILABLE` and `HOST_MAIL_UNAVAILABLE`
until Kyle opens them — because a provider needs an account and a credential in Kyle's name, a new `HostFeature` is a
published contract, and both carry the agent's words to a real messaging network (`docs/loop/KYLE.md` items 2, 3 and
4) — if wrong, the record is rejected and P18's code stays dormant behind its refusals, with nothing to undo on a deploy.

## Context

The Muse survey of 2026-12-10 found two ways into Muse that no fletch contract covered: a WhatsApp link that carries one
side chat (G-14), and Muse Mail, the agent's own mailbox, where mail from the person's verified address instructs the
agent (G-15). S-P18-01 asked Muse how both work (P18's contract). Neither can run on a fletch deploy today: no messaging
provider is configured and no host has a `channels` feature, and the single-account host refuses mail.

## Options

- **Proposed:** the rules in the agent, the transports behind host refusals, one door per transport for Kyle.
- Rejected: a provider bridge run by the agent itself (a phone number or bot account the agent signs up for is an
  account in someone's name and reaches a real network without Kyle).
- Rejected: owner mail as the person's request on a matching `From:` alone (anyone can write any `From:`; Muse itself
  ties it to authentication, B-P18-10).

## Consequences

`@qyvr/host` is not changed: a new `HostFeature` is Kyle's (item 3), so the agent writes the refusal in the host's own
shape (`ChannelRefusal` in `packages/agent/src/channels/apps.ts`) and asks for the feature in KYLE.md. P18's tier-1
tasks run against a fake provider and fake platform mail; its tier-2 tasks grade the agent's words, which need no
transport. When Kyle names a provider and adds the feature, `channelProviderOf` returns the host's provider in place of
the refusal, and nothing else in the agent changes. The agent gets no mail address of its own and no tool that sends
mail; the person's own address, once verified in settings, is the only mail that instructs it.
