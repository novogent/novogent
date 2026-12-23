import type { LiveEngine } from "@novogent/api/schemas/voice";
import {
  callReason,
  inSentences,
  spokenLog,
  useCall,
  type BotChat,
  type CallTranslate,
  type LiveHearing,
  type TimelineEntry,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useShell } from "@/components/shell/shell-context";
import { micProblem } from "@/components/voice/audio";
import type { LiveLine } from "@/components/voice/live/line";
import { LIVE_ENGINES } from "@/components/voice/live/voice-live-engines";
import { stopReading } from "@/components/voice/read-aloud";
import { pauseVoiceNotes } from "@/components/voice/voice-note";
import { VoicePlayer } from "@/components/voice/voice-player";
import { VoiceWire } from "@/components/voice/voice-wire";
import { deviceStorage } from "@/lib/device-storage";
import { usePageHold } from "@/lib/page-hold";
import { client, orpc } from "@/utils/orpc";

import { useAnsweredCall, useTalking } from "./answered";
import { LiveCall, LiveFailed, liveHistory } from "./live-call";
import { MicEar } from "./mic-ear";
import { CallSounds } from "./sounds";

/** Call actions Chromium's media session offers that the DOM types do not list yet. */
type CallAction = MediaSessionAction | "hangup" | "togglemicrophone";

/** Sets a media session action; a browser that does not know the action refuses it, and that is fine. */
function setAction(session: MediaSession, action: CallAction, handler: (() => void) | null): void {
  try {
    // The method takes any action name the browser knows and throws for the others.
    Reflect.apply(session.setActionHandler, session, [action, handler]);
  } catch {
    // Not offered here.
  }
}

/** A live voice hears the turn itself: there is nothing for the call to hear live. */
const NO_HEARING: LiveHearing = {
  push: () => undefined,
  end: () => Promise.resolve(null),
  drop: () => undefined,
};

/** The messages said on a call, marked on this device. */
export const spoken = spokenLog(typeof window === "undefined" ? null : deviceStorage());

/**
 * A call with one Bot on the web: the call itself from `packages/core`, with a few soft cues, on
 * one of two lines. Turn by turn, the browser's microphone and one voice socket that hears each
 * turn live and brings the Bot's voice as it is made; or, where the Bot is set to one and its keys
 * can start it, a live voice engine that talks with the person and hands each request to the Bot.
 */
export function useBotCall({
  botId,
  topic,
  name,
  chat,
  entries,
}: {
  botId: string;
  topic: string | null;
  /** The Bot's name, for the system's media controls. */
  name: string;
  chat: BotChat;
  entries: TimelineEntry[];
}) {
  const { t } = useTranslation();
  const { speechLanguage } = useShell();
  const sounds = useRef<CallSounds | null>(null);
  const player = useRef<VoicePlayer | LiveCall | null>(null);
  const wire = useRef<VoiceWire | null>(null);
  const liveCall = useRef<LiveCall | null>(null);
  // The person can leave a live voice that fails for turn by turn, for the rest of this chat.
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
  const engineNow = useRef(engine);
  engineNow.current = engine;
  const line = useMemo<LiveLine>(
    () => ({
      botId,
      grant: (live, body) => client.voice.live.grant({ botId, engine: live, ...body }),
      release: async (live, releaseId) => {
        await client.voice.live.release({ botId, engine: live, releaseId });
      },
    }),
    [botId],
  );
  // A grant carries the history it was opened with, so the call takes the one prewarmed for it.
  const history = useMemo(() => liveHistory(entries), [entries]);
  const historyNow = useRef(history);
  historyNow.current = history;
  const historyKey = JSON.stringify(history);
  // Opening a WebSocket engine's session costs nothing, so it is ready before the call starts.
  useEffect(() => {
    if (engine) LIVE_ENGINES[engine].prewarm?.(line, historyNow.current);
  }, [engine, line, historyKey]);

  const call = useCall({
    client,
    botId,
    topic,
    chat,
    entries,
    linkWord: t("voice.linkWord"),
    language: speechLanguage.spoken,
    makeEar: (events) => liveCall.current?.ear(events) ?? new MicEar(events),
    makeMouth: (disconnected) => {
      wire.current?.close();
      player.current?.close();
      wire.current = new VoiceWire(botId, disconnected);
      liveCall.current = null;
      if (engineNow.current) {
        const live = new LiveCall(engineNow.current, line, historyNow.current);
        liveCall.current = live;
        player.current = live;
        return live;
      }
      const mouth = new VoicePlayer(wire.current);
      player.current = mouth;
      return mouth;
    },
    listen: (language, partial) => {
      if (liveCall.current) return NO_HEARING;
      wire.current ??= new VoiceWire(botId);
      return wire.current.listen(language, partial);
    },
    transcribe: async (wav, language) => {
      const audio = new File([wav], "turn.wav", { type: "audio/wav" });
      return (await client.voice.transcribe({ botId, audio, language })).text;
    },
    micProblem: (error) => (error instanceof LiveFailed ? "liveFailed" : micProblem(error)),
    onSpoken: (text, at) => spoken.add(botId, text, at),
    onEnded: () => {
      sounds.current?.close();
      sounds.current = null;
      player.current?.close();
      player.current = null;
      liveCall.current = null;
      wire.current?.close();
      wire.current = null;
    },
  });

  const { start: startCall, state } = call;
  const start = useCallback(
    (opening?: string) => {
      stopReading();
      pauseVoiceNotes();
      sounds.current?.close();
      sounds.current = new CallSounds();
      sounds.current.connecting();
      startCall(opening);
    },
    [startCall],
  );

  // An answered call waits for the line it runs on; the Bot opens by saying why it called.
  useTalking(call.open);
  useAnsweredCall(botId, topic, !status.isPending && !call.open, ({ why }) => {
    const say: CallTranslate = (key, values) => t(key, values ?? {});
    start(inSentences(callReason(why, say)));
  });

  // The cues mark what a person would otherwise have to look for.
  const heard = useRef(false);
  const phase = state.phase;
  usePageHold(call.open);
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
    call.end();
  }, [call]);

  // Out of sight (another tab, a hidden window, a locked screen) the system's media controls name
  // the call and can mute or end it.
  const muted = state.muted;
  const latest = useRef({ end, mute: call.mute, muted });
  latest.current = { end, mute: call.mute, muted };
  useEffect(() => {
    const session = "mediaSession" in navigator ? navigator.mediaSession : null;
    if (!session || !call.open || typeof MediaMetadata === "undefined") return;
    session.metadata = new MediaMetadata({
      title: t("call.heading", { name }),
      artist: t("app.name"),
    });
    setAction(session, "hangup", () => latest.current.end());
    setAction(session, "togglemicrophone", () => latest.current.mute(!latest.current.muted));
    return () => {
      setAction(session, "hangup", null);
      setAction(session, "togglemicrophone", null);
      session.metadata = null;
    };
  }, [call.open, name, t]);
  useEffect(() => {
    if (!call.open || !("mediaSession" in navigator)) return;
    void navigator.mediaSession.setMicrophoneActive?.(!muted)?.catch(() => undefined);
  }, [call.open, muted]);

  // A live voice that failed starts over on a fresh session; the microphone alone is asked again.
  const { restart, retry: askAgain } = call;
  const retry = useCallback(() => {
    if (liveCall.current) restart();
    else askAgain();
  }, [restart, askAgain]);
  const leaveLive = useCallback(() => {
    engineNow.current = null;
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
    live: liveCall.current !== null,
    turnByTurn: leaveLive,
  };
}

export type BotCall = ReturnType<typeof useBotCall>;
