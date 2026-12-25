import type { AppRouterClient } from "@novogent/api/routers/index";
import type { SpeechLanguage } from "@novogent/api/schemas/appearance";
import type { RingingCall, SettleCallInput } from "@novogent/api/schemas/calls";
import type { LiveEngine } from "@novogent/api/schemas/voice";
import { useTranslation } from "@novogent/i18n";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";

import type { TimelineEntry } from "../chat/timeline.ts";
import { followLive } from "../live-feed.ts";
import { callReason, type CallTranslate } from "../notifications/calls.ts";
import { inSentences } from "../notifications/notes.ts";
import type { BotChat } from "../react/use-bot-chat.ts";
import { putAnswered, useAnsweredCall, useTalking } from "../voice/answered.ts";
import { CallSounds } from "../voice/cues.ts";
import { openWork } from "../voice/jobs.ts";
import type { LiveLine } from "../voice/live/line.ts";
import { LIVE_ENGINES } from "../voice/live/voice-live-engines.ts";
import { LiveCall, LiveFailed, liveHistory } from "../voice/live-call.ts";
import { MicEar } from "../voice/mic-ear.ts";
import type { VoicePlatform } from "../voice/platform.ts";
import { micProblem } from "../voice/problems.ts";
import { pauseVoiceNotes, stopReading } from "../voice/reading.ts";
import type { spokenLog } from "../voice/spoken-log.ts";
import { useCall, type LiveHearing } from "../voice/use-call.ts";
import { VoicePlayer } from "../voice/voice-player.ts";
import { VoiceWire } from "../voice/voice-wire.ts";
import { useApi } from "./api.ts";
import { cardTarget } from "./board.ts";
import { useTopic } from "./topic-actions.ts";

/** A live voice hears the turn itself: there is nothing for the call to hear live. */
const NO_HEARING: LiveHearing = {
  push: () => undefined,
  end: () => Promise.resolve(null),
  drop: () => undefined,
};

/** The Bot's open tasks and decisions this person may see, in the words a call carries them in. */
function useOpenWork(botId: string, enabled: boolean): string {
  const { orpc } = useApi();
  const reading = { enabled, staleTime: 60_000, meta: { ownErrorState: true } };
  const board = useQuery({ ...orpc.board.list.queryOptions(), ...reading }).data;
  const waiting = useQuery({ ...orpc.company.waiting.queryOptions(), ...reading }).data;
  return useMemo(() => {
    if (!enabled) return "";
    const cards = (board?.columns ?? []).flatMap((column) => column.cards);
    return openWork(
      cards.filter((card) => cardTarget(card) === botId),
      (waiting?.decisions ?? []).filter((decision) => decision.bot === botId),
    );
  }, [enabled, board, waiting, botId]);
}

/**
 * A call with one Bot in an app: the call itself (`useCall`), with a few soft cues, on one of two
 * lines. Turn by turn, the app's microphone and one voice socket that hears each turn live and
 * brings the Bot's voice as it is made; or, where the Bot is set to one and its keys can start it,
 * a live voice engine that talks with the person and hands each request to the Bot.
 */
export function useBotCall({
  botId,
  topic,
  chat,
  entries,
  platform,
  language,
  spoken,
  client: sender,
  onStart,
}: {
  botId: string;
  topic: string | null;
  chat: BotChat;
  entries: TimelineEntry[];
  platform: VoicePlatform;
  /** The language the person speaks. */
  language: SpeechLanguage;
  /** Where this device marks what was said rather than typed. */
  spoken: ReturnType<typeof spokenLog>;
  /** Sends a turn's recording, where the app's own client cannot carry a file. */
  client?: AppRouterClient;
  /** A call begins, before anything of it sounds. */
  onStart?: () => void;
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const sounds = useRef<CallSounds | null>(null);
  const player = useRef<VoicePlayer | LiveCall | null>(null);
  const wire = useRef<VoiceWire | null>(null);
  const liveCall = useRef<LiveCall | null>(null);
  const [live, setLive] = useState(false);
  // The person can leave a live voice that fails for turn by turn, for the rest of this chat.
  const leftLive = useRef(false);
  const [turnByTurn, setTurnByTurn] = useState(false);
  const status = useQuery({
    ...orpc.voice.live.status.queryOptions({ input: { botId } }),
    staleTime: 60_000,
    retry: false,
    meta: { ownErrorState: true },
  });
  // Hermes resolves Automatic; an engine chosen by name whose keys are gone talks turn by turn.
  const resolved = status.data?.mode;
  const engine: LiveEngine | null =
    !turnByTurn &&
    resolved !== undefined &&
    resolved !== "chained" &&
    status.data?.engines.some((row) => row.engine === resolved && row.available)
      ? resolved
      : null;
  const line = useMemo<LiveLine>(
    () => ({
      botId,
      platform,
      grant: (each, body) => client.voice.live.grant({ botId, engine: each, ...body }),
      release: async (each, releaseId) => {
        await client.voice.live.release({ botId, engine: each, releaseId });
      },
    }),
    [botId, platform, client],
  );
  // A grant carries the history it was opened with, so the call takes the one prewarmed for it.
  const history = useMemo(() => liveHistory(entries), [entries]);
  const historyKey = JSON.stringify(history);
  const prewarm = useEffectEvent(() => {
    if (engine) LIVE_ENGINES[engine].prewarm?.(line, history);
  });
  // Opening a WebSocket engine's session costs nothing, so it is ready before the call starts.
  useEffect(() => prewarm(), [engine, line, historyKey]);

  const [talking, setTalking] = useState(false);
  // In a shared topic the others read what the Bot says, so it is told nothing only this person sees.
  // `chat.audience` is null too before the topics are read, so the topic itself has to say so.
  const listed = useTopic(botId, topic);
  const alone = topic === null || (listed !== null && !listed.audience);
  const work = useOpenWork(botId, talking && alone);

  const call = useCall({
    client,
    botId,
    topic,
    chat,
    entries,
    linkWord: t("voice.linkWord"),
    lines: {
      stillThere: t("call.stillThere"),
      stillWorking: t("call.stillWorking"),
      stillWaiting: t("call.stillWaiting"),
      restInChat: t("call.jobs.restInChat"),
    },
    work,
    language,
    makeEar: (events) => liveCall.current?.ear(events) ?? new MicEar(events, platform),
    makeMouth: (disconnected) => {
      wire.current?.close();
      player.current?.close();
      wire.current = new VoiceWire(botId, platform, disconnected);
      const voice = engine && !leftLive.current ? new LiveCall(engine, line, history) : null;
      liveCall.current = voice;
      setLive(voice !== null);
      const mouth = voice ?? new VoicePlayer(wire.current, platform);
      player.current = mouth;
      return mouth;
    },
    listen: (heardIn, partial) => {
      if (liveCall.current) return NO_HEARING;
      wire.current ??= new VoiceWire(botId, platform);
      return wire.current.listen(heardIn, partial);
    },
    transcribe: async (wav, heardIn) => {
      const audio = await platform.wavFile(wav);
      try {
        return (await (sender ?? client).voice.transcribe({ botId, audio, language: heardIn }))
          .text;
      } finally {
        platform.forget(audio);
      }
    },
    micProblem: (error) =>
      error instanceof LiveFailed ? "liveFailed" : micProblem(error, platform),
    onSpoken: (text, at) => spoken.add(botId, text, at),
    onEnded: () => {
      sounds.current?.close();
      sounds.current = null;
      player.current?.close();
      player.current = null;
      liveCall.current = null;
      setLive(false);
      wire.current?.close();
      wire.current = null;
    },
  });

  const { start: startCall, end: endCall, restart, retry: askAgain, state } = call;
  const start = useCallback(
    (opening?: string) => {
      stopReading();
      pauseVoiceNotes();
      onStart?.();
      sounds.current?.close();
      sounds.current = new CallSounds(platform);
      sounds.current.connecting();
      startCall(opening);
    },
    [startCall, platform, onStart],
  );

  // An answered call waits for the line it runs on; the Bot opens by saying why it called.
  useTalking(call.open);
  useEffect(() => setTalking(call.open), [call.open]);
  useAnsweredCall(botId, topic, !status.isPending && !call.open, ({ why }) => {
    const say: CallTranslate = (key, values) => t(key, values ?? {});
    start(inSentences(callReason(why, say)));
  });

  // The chat says why the call is over until something new is said in it.
  const place = `${botId} ${topic ?? ""}`;
  const [forgotten, setForgotten] = useState<string | null>(null);
  const told = useEffectEvent((unheard: boolean) => setForgotten(unheard ? place : null));
  useEffect(() => told(state.unheard), [state.unheard]);
  const newest = chat.turn?.startedAt ?? 0;
  useEffect(() => {
    if (state.endedAt !== null && newest > state.endedAt) setForgotten(null);
  }, [newest, state.endedAt]);

  // The cues mark what a person would otherwise have to look for.
  const heard = useRef(false);
  const { phase } = state;
  useEffect(() => {
    const cues = sounds.current;
    if (!cues) return;
    if (phase === "connecting") {
      heard.current = false;
      return;
    }
    cues.quiet();
    if (phase === "listening" && !heard.current) {
      heard.current = true;
      cues.play("listening");
    } else if (phase === "waiting") cues.play("knock");
    else if (phase === "ended") cues.play("ended");
  }, [phase]);
  useEffect(() => {
    if (state.problem) sounds.current?.quiet();
  }, [state.problem]);

  const end = useCallback(() => {
    sounds.current?.play("ended");
    endCall();
  }, [endCall]);
  // A live voice that failed starts over on a fresh session; the microphone alone is asked again.
  const retry = useCallback(() => {
    if (liveCall.current) restart();
    else askAgain();
  }, [restart, askAgain]);
  const { stopHelper } = chat;
  const stopJob = useCallback(
    (id: string) => stopHelper(id).catch(() => tell({ text: t("chat.helpers.stopFailed") })),
    [stopHelper, tell, t],
  );
  const leaveLive = useCallback(() => {
    leftLive.current = true;
    setTurnByTurn(true);
    restart();
  }, [restart]);

  return {
    ...call,
    start,
    end,
    retry,
    player,
    /** This call runs on a live voice engine. */
    live,
    /** The last call in this chat ended because nobody spoke. */
    forgotten: forgotten === place,
    /** Stops one of the call's jobs; the others go on. */
    stopJob,
    turnByTurn: leaveLive,
  };
}

/**
 * The Bot calling the person now: the server rings every open app, and whichever answers first gets
 * the call. `open` takes the person to the conversation, which starts the call it was answered with.
 */
export function useIncomingCalls(open: (botId: string, topic: string | null) => unknown) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [call, setCall] = useState<RingingCall | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(
    () =>
      followLive(client, (signal) => {
        if (signal.type === "call") setCall(signal.call);
        // The server says it again once the stream is back.
        else if (signal.type === "drop") setCall(null);
      }),
    [client],
  );

  const changed = useCallback(
    () => void queryClient.invalidateQueries({ queryKey: orpc.notifications.key() }),
    [queryClient, orpc],
  );
  const denied = useCallback(
    (name: string) => {
      tell({ text: t("call.incoming.notAskedDone", { name }) });
      changed();
    },
    [changed, tell, t],
  );
  const settle = useCallback(
    async (id: string, as: SettleCallInput["as"], unasked?: string) => {
      setBusy(true);
      try {
        const { call: mine } = await client.notifications.settleCall({ id, as });
        setCall((now) => (now?.id === id ? null : now));
        if (unasked) denied(unasked);
        else if (as === "declineAndStop") changed();
        if (as !== "answer") return;
        if (!mine) {
          tell({ text: t("call.incoming.over") });
          return;
        }
        // In this order, so a chat that is open already starts the call once nothing covers it.
        await open(mine.botId, mine.topic);
        putAnswered(mine);
      } catch {
        tell({ text: t("call.incoming.failed") });
      } finally {
        setBusy(false);
      }
    },
    [client, denied, changed, open, tell, t],
  );
  const stopAsked = useCallback(
    (botId: string, name: string) =>
      client.notifications.setBot({ botId, callsWhenAsked: false }).then(
        () => denied(name),
        () => tell({ text: t("call.incoming.failed") }),
      ),
    [client, denied, tell, t],
  );
  const say: CallTranslate = (key, values) => t(key, values ?? {});
  return {
    busy,
    /** Settles the call `id`, which a note may name after the ring is gone. */
    settle,
    /** This Bot rings no more for calls it says the person asked for. */
    stopAsked,
    call,
    heading: call ? t("call.incoming.heading", { name: call.botName }) : "",
    reason: call ? callReason(call.why, say) : [],
    /** Settles the ringing call; stopping one the person never asked for says so. */
    answer: (as: SettleCallInput["as"]) => {
      if (!call) return;
      const unasked = as === "declineAndStop" && call.why.kind === "asked";
      void settle(call.id, as, unasked ? call.botName : undefined);
    },
  };
}
