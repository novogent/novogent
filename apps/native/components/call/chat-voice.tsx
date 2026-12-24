import type { BotChat, TimelineEntry } from "@novogent/core";
import { type RefObject, useCallback, useEffect, useRef } from "react";

import { DictationButton } from "@/components/voice/dictation";
import { ReadAloudButton } from "@/components/voice/read-aloud";

import { CallButton } from "./call-button";
import { CallSurface } from "./call-surface";
import { type BotCall, useBotCall } from "./use-bot-call";

/** What the chat's composer offers for putting words into it. */
interface ComposerLike {
  focus: () => void;
  setText: (text: string) => void;
}

/** The person's messages that were said; `_said` is a turn that may have just joined the log. */
const spokenAmong = (
  log: BotCall["spoken"],
  botId: string,
  entries: TimelineEntry[],
  _said: string | null | undefined,
) => log.spokenIn(botId, entries);

/**
 * Everything a Bot Chat needs to talk out loud, as pieces the chat places where they belong: the
 * call button for the header, the microphone for the composer, Read aloud for a reply, the spoken
 * marks for the thread and the call itself. Leaving the chat unmounts it, which hangs up.
 */
export function useChatVoice({
  botId,
  topic,
  name,
  hue,
  chat,
  entries,
  draft,
  composer,
  activity,
}: {
  botId: string;
  topic: string | null;
  name: string;
  hue: number;
  chat: BotChat;
  entries: TimelineEntry[];
  draft: string;
  composer: RefObject<ComposerLike | null>;
  /** What the Bot is doing now, while it works. */
  activity: string | null;
  wide?: boolean;
}) {
  const call = useBotCall({ botId, topic, name, chat, entries });
  const spoken = spokenAmong(call.spoken, botId, entries, call.state.you);
  // The words arrive after the recording ended, onto whatever the box holds by then.
  const written = useRef(draft);
  useEffect(() => {
    written.current = draft;
  }, [draft]);
  const insert = useCallback(
    (text: string) => {
      const before = written.current.trimEnd();
      composer.current?.setText(before ? `${before} ${text}` : text);
    },
    [composer],
  );
  const readAloud = useCallback(
    (reply: { id: string; text: string }) => (
      <ReadAloudButton botId={botId} name={name} id={reply.id} text={reply.text} />
    ),
    [botId, name],
  );
  const { fold, open } = call;
  const { audience } = chat;
  const microphone = { botId, topic, audience, disabled: open };
  return {
    callButton: <CallButton call={call} name={name} />,
    dictation: <DictationButton {...microphone} onText={insert} />,
    dictateInto: (onText: (text: string) => void) => (
      <DictationButton {...microphone} onText={onText} wordsOnly />
    ),
    readAloud,
    spoken,
    surface: open ? (
      <CallSurface
        call={call}
        botId={botId}
        name={name}
        hue={hue}
        activity={activity}
        working={chat.state === "working"}
        onTypeInstead={() => composer.current?.focus()}
        onOpenChat={() => fold(true)}
      />
    ) : null,
  };
}
