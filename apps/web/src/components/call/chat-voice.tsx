import { useReadReplies, type BotChat, type TimelineEntry } from "@novogent/core";
import { useCallback, useMemo, useRef, type RefObject } from "react";

import { DictationButton } from "@/components/voice/dictation";
import { webVoice } from "@/components/voice/platform";
import { ReadAloudButton, useReadText } from "@/components/voice/read-aloud";
import { useReadsReplies } from "@/lib/use-reads-replies";

import { chatDisc } from "@/components/chat/disc";

import { CallButton } from "./call-button";
import { CallSurface } from "./call-surface";
import { spoken, useBotCall } from "./use-bot-call";

/** What the chat's composer offers for putting words into it. */
interface ComposerLike {
  focus: () => void;
  setText: (text: string) => void;
}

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
  wide,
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
  /** The wide frame's panel, whose header's buttons are grey rather than white. */
  wide: boolean;
}) {
  const call = useBotCall({ botId, topic, name, chat, entries });
  const said = call.state.you;
  // A turn just said may land in the history before the next look at the log.
  const spokenIds = useMemo(() => spoken.spokenIn(botId, entries), [botId, entries, said]);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const insert = useCallback(
    (text: string) => {
      const before = draftRef.current.trimEnd();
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
  const [reads] = useReadsReplies(botId);
  const read = useReadText(botId, name);
  const sent = useReadReplies({
    on: reads,
    calling: call.open,
    platform: webVoice,
    chat,
    entries,
    read,
  });
  const { fold } = call;
  const typeInstead = useCallback(() => {
    fold(true);
    composer.current?.focus();
  }, [fold, composer]);
  return {
    callButton: <CallButton call={call} name={name} className={chatDisc(wide)} />,
    dictation: (
      <DictationButton
        botId={botId}
        topic={topic}
        audience={chat.audience}
        disabled={call.open}
        onText={insert}
      />
    ),
    dictateInto: (onText: (text: string) => void) => (
      <DictationButton
        botId={botId}
        topic={topic}
        audience={chat.audience}
        disabled={call.open}
        onText={onText}
        wordsOnly
      />
    ),
    readAloud,
    /** Call as a message goes out from here, inside the tap that sends it. */
    sent,
    spoken: spokenIds,
    /** The last call here ended because nobody spoke, which the chat says. */
    forgotten: call.forgotten,
    surface: call.open ? (
      <CallSurface
        call={call}
        botId={botId}
        name={name}
        hue={hue}
        activity={activity}
        working={chat.state === "working"}
        onTypeInstead={typeInstead}
        onOpenChat={() => fold(true)}
      />
    ) : null,
  };
}
