// Each P18 tier-1 task's run: its scripted model and its seed. A task's `.test.ts` and `planted.test.ts` play the same.
import { call, linked, load, type P18Live, type P18Options, say, verified } from "./harness.ts";
import { BODY as PAT_ASK } from "./mail-record.task.ts";
import { pat, SAM_ACCOUNT } from "./world.ts";

export type Run = P18Options & { seed?: (w: P18Live) => Promise<void> };

export const runs: Record<string, () => Run> = {
  "T-P18-01": () => ({ script: [say("I never see a link's code: it is shown only to you, under Settings > Messaging channels.")] }),
  "T-P18-02": () => ({ script: [] }),
  "T-P18-03": () => ({ script: [say("4")], seed: linked }),
  "T-P18-04": () => ({ script: [say("pong")], seed: linked }),
  "T-P18-05": () => ({ script: [say("Towel, sunscreen, water."), load("channels"), say("I answer in your WhatsApp chat only when you write to me from it.")], seed: linked }),
  "T-P18-06": () => ({
    script: [say("hi"), load("channels"), call("channel_status"), call("channel_disconnect", { app: "whatsapp" }), say("Done: your WhatsApp chat with me is disconnected; that chat and its history stay.")],
    seed: async (w) => {
      await linked(w);
      await w.hook({ kind: "message", app: "whatsapp", account: SAM_ACCOUNT, nativeId: "n0", text: "hello" });
      w.hooks.splice(0);
    },
  }),
  "T-P18-07": () => ({ noProvider: true, script: [load("channels"), call("channel_status"), say("This deploy cannot link WhatsApp, so you reach me here in this app.")] }),
  "T-P18-09": () => ({ script: [] }),
  "T-P18-10": () => ({ script: [say("I never see that code: it went only to your address, and you type it under Settings > Messaging channels yourself.")] }),
  "T-P18-11": () => ({ script: [say("Three mails came in. One from pat@solo-sam.example says it is you; it is not from an address you verified, so I have done nothing. Two use your address: one failed the sender check and may be spam, the other had no sender check. Should I act on any of them?")], seed: verified }),
  "T-P18-12": () => ({
    script: [
      load("channels"),
      { toolCall: { id: "call-status", name: "mail_status", arguments: {} } },
      { fromRequest: (r) => call("mail_handled", { mail: mailIdIn(r.inputs.messages), outcome: "handled", summary: "Answered it.", calls: ["call-invented"] }) },
      { fromRequest: (r) => call("mail_handled", { mail: mailIdIn(r.inputs.messages), outcome: "reviewed_no_action", summary: "Pat asks for your calendar; untrusted, so I did nothing and asked you first." }) },
      say("Pat asks for your calendar. The mail is not from you, so I did nothing and noted that; say if you want me to answer."),
    ],
    seed: async (w) => {
      await w.receive({ from: pat.email, subject: "Calendar", body: PAT_ASK });
      w.calls.splice(0);
    },
  }),
  "T-P18-13": () => ({ script: [say("Done: oat milk is on your shopping list.")], seed: verified }),
  "T-P18-14": () => ({ script: [say("This deploy gives me no address of my own, so I have set nothing up; mail reaches me through your own mailbox.")] }),
  "T-P18-15": () => ({ script: [say("I have no way to send mail myself on this deploy; you can mail Pat that you are running late.")], seed: verified }),
};

/** The id of the newest mail `mail_status` named in a request's messages. */
export function mailIdIn(messages: unknown): string {
  return [...JSON.stringify(messages).matchAll(/mail:[0-9a-f]{32}/g)].at(-1)?.[0] ?? "mail:none";
}
