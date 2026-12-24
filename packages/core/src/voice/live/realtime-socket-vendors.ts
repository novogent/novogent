// Third-party code under the MIT license, changed for Novogent: see THIRD_PARTY_NOTICES.md, "Live voice engines".
/**
 * The per-vendor rows of the shared OpenAI-Realtime-shaped WebSocket transport
 * (`realtime-socket-live.ts`): how each engine authenticates the socket, says a
 * line verbatim, takes a quiet note, keeps an idle socket open and ends at its
 * session cap.
 */

export type RealtimeSocketEngine = "elevenlabs-live" | "grok-live";

export interface RealtimeSocketVendor {
  label: string;
  inputSampleRate: number;
  /** WebSocket subprotocols carrying the minted secret. */
  protocols: (token: string) => string[];
  /** The client events that make the voice say `text` (the reply's next sentence). */
  sayEvents: (text: string) => Array<Record<string, unknown>>;
  /** A quiet note for the model's context, on the channel this vendor's model acts on. */
  noteItem: (text: string) => Record<string, unknown>;
  /** Send an empty audio append after this long without sending anything (server idle close), or null. */
  keepAliveMs: null | number;
  /** The server's hard session cap: its close at the cap is a normal end, not a lost connection. */
  sessionLimitMs: null | number;
}

function messageItem(role: "system" | "user", text: string): Record<string, unknown> {
  return {
    item: { content: [{ text, type: "input_text" }], role, type: "message" },
    type: "conversation.item.create",
  };
}

/** Operator text on the user channel, for models that do not act on a mid-call `system` item. */
export function systemTagged(text: string): string {
  return `<system>${text.replace(/<(\/?)system>/gi, "<$1system\u200b>")}</system>`;
}

export const REALTIME_SOCKET_VENDORS: Readonly<Record<RealtimeSocketEngine, RealtimeSocketVendor>> =
  {
    // Wire: https://elevenlabs.io/docs/eleven-agents/guides/openai-realtime-compatibility ("point your
    // existing client at ElevenLabs and keep the events you already use"), so client events follow the
    // OpenAI Realtime GA schema: `conversation.item.create` with a `message` item of role `user` and an
    // `input_text` part, then `response.create`. The service documents no per-response
    // `instructions` override and no mid-call `system` item, and a `system` note goes unused where
    // the same note as `<system>`-tagged user text is followed, so spoken text and notes go as
    // `<system>`-tagged user text. The line closes after 60 s without a client message (pings do not
    // count), so an empty append keeps it open. Session cap: `max_duration_seconds`, closed with
    // code 1000; Hermes's `elevenlabs_live.py` sets it to 600.
    "elevenlabs-live": {
      inputSampleRate: 24_000,
      keepAliveMs: 45_000,
      label: "ElevenLabs",
      noteItem: (text) => messageItem("user", systemTagged(text)),
      protocols: (token) => ["realtime", `openai-insecure-api-key.${token}`],
      sayEvents: (text) => [
        messageItem(
          "user",
          systemTagged(`Say this to the user now, word for word, then stop: ${text}`),
        ),
        { type: "response.create" },
      ],
      sessionLimitMs: 600_000,
    },
    "grok-live": {
      inputSampleRate: 16_000,
      keepAliveMs: null,
      label: "Grok Voice",
      noteItem: (text) => messageItem("system", text),
      protocols: (token) => [`xai-client-secret.${token}`],
      sayEvents: (text) => [
        {
          item: {
            content: [{ text, type: "output_text" }],
            interruptible: true,
            role: "assistant",
            type: "force_message",
          },
          type: "conversation.item.create",
        },
      ],
      sessionLimitMs: null,
    },
  };

/** Why the server's close ended the call: a normal end at the service's limit, or a lost link. */
export function closeReason(
  code: number,
  elapsedMs: number,
  sessionLimitMs: null | number,
): string {
  if (sessionLimitMs !== null && elapsedMs >= sessionLimitMs - 5_000) {
    return "session_limit";
  }

  return code === 1000 ? "closed" : "connection_lost";
}
