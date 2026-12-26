import {
  CALL_FACE,
  CALL_PROBLEM_TEXT,
  callClock,
  callStatusKey,
  isMicProblem,
  jobName,
  type CallState,
} from "@novogent/core";
import { useVoiceStatus } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { ChevronDown, Keyboard, Mic, MicOff, PhoneOff, Square } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { useAskingMicrophone } from "@/components/voice/audio";
import { CallLanguage } from "@/components/voice/speech-language";
import { VoiceSheet } from "@/components/voice/voice-sheet";

import { CallHalo } from "./call-halo";
import "./call.css";
import type { BotCall } from "./use-bot-call";

/** The face in the middle of the call; the rings of dots start just outside it. */
const FACE_SIZE = 128;

/**
 * A call with a Bot, full screen: its name and the call's time on top, its large live face in rings
 * of dots that move with whoever is talking, the sentence it is saying lighting up word by word,
 * the person's words near the bottom as they say them, and Type instead, the microphone and End
 * call. Esc and the chevron fold it back into the chat, where the header's pill is the way back.
 */
export function CallSurface({
  call,
  botId,
  name,
  hue,
  activity,
  working,
  onTypeInstead,
  onOpenChat,
}: {
  call: BotCall;
  botId: string;
  name: string;
  hue: number;
  /** What the Bot is doing now, in present tense, while it works. */
  activity: string | null;
  working: boolean;
  onTypeInstead: () => void;
  onOpenChat: () => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [voiceOpen, setVoiceOpen] = useState(false);
  const { state } = call;
  const shown = call.open && !state.folded;
  const voice = useVoiceStatus(botId, call.open);
  // A live voice hears and speaks by itself; the Bot's own voice matters turn by turn only.
  const notSetUp =
    state.problem === "notSetUp" ||
    (!call.live && voice.data !== undefined && (!voice.data.hears || !voice.data.speaks));

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (shown && !dialog.open) {
      dialog.showModal();
      // The call itself takes focus, not a control a stray Enter could press.
      dialog.focus();
    } else if (!shown && dialog.open) dialog.close();
  }, [shown]);

  const problem = notSetUp ? "notSetUp" : state.problem;
  const asking = useAskingMicrophone(call.open && state.phase === "connecting" && !problem);
  const status = asking
    ? t("voice.dictation.allowMic")
    : working && activity && state.phase === "thinking" && !state.muted
      ? activity
      : t(callStatusKey(state), { name });
  const { player } = call;
  const botLevel = useCallback(() => player.current?.level() ?? 0, [player]);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      data-phase={state.phase}
      onCancel={(event) => {
        event.preventDefault();
        call.fold(true);
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none border-0 bg-bg p-0 text-ink outline-none backdrop:bg-bg"
    >
      <div className="call-open relative flex h-full flex-col overflow-hidden pt-(--ng-inset-top) pb-[max(env(safe-area-inset-bottom),16px)]">
        <h2 id={titleId} className="sr-only">
          {t("call.heading", { name })}
        </h2>
        <div className="relative grid h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center px-3">
          <IconButton
            onClick={() => call.fold(true)}
            label={t("chat.back")}
            className="justify-self-start"
          >
            <ChevronDown aria-hidden />
          </IconButton>
          <div className="flex h-11 max-w-56 min-w-0 items-center gap-2 rounded-full bg-elevated px-4 shadow-card">
            <span aria-hidden className="truncate text-subhead font-semibold">
              {name}
            </span>
            <span aria-hidden className="size-1 shrink-0 rounded-full bg-ink-3" />
            <Clock state={state} />
          </div>
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-5 text-center">
          <CallHalo
            phase={state.phase}
            muted={state.muted}
            active={shown}
            personLevel={call.level}
            botLevel={botLevel}
            faceSize={FACE_SIZE}
          >
            <BotFace
              botId={botId}
              hue={hue}
              size={FACE_SIZE}
              state={problem && isMicProblem(problem) ? "error" : CALL_FACE[state.phase]}
              level={state.phase === "speaking" ? botLevel : call.level}
            />
          </CallHalo>
          <p
            aria-live="polite"
            className={`min-h-6 text-subhead text-ink-2 ${working && state.phase === "thinking" && activity ? "text-shimmer" : ""}`}
          >
            {status}
          </p>
          {/* One reserved place for all that comes and goes, so the face above holds still. */}
          <div className="flex min-h-24 max-w-120 shrink-0 flex-col items-center gap-4">
            {state.spoken && state.phase === "speaking" ? (
              <SpokenSentence key={state.spoken.id} text={state.spoken.text} call={call} />
            ) : null}
            {problem ? (
              <Problem text={t(CALL_PROBLEM_TEXT[problem], { name })}>
                {problem === "notSetUp" ? (
                  <Button onClick={() => setVoiceOpen(true)}>{t("call.chooseVoice")}</Button>
                ) : isMicProblem(problem) ? (
                  <Button onClick={call.retry}>{t("call.tryAgain")}</Button>
                ) : problem === "liveFailed" ? (
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button onClick={call.retry}>{t("call.tryAgain")}</Button>
                    <Button variant="quiet" onClick={call.turnByTurn}>
                      {t("call.turnByTurn")}
                    </Button>
                  </div>
                ) : null}
              </Problem>
            ) : state.phase === "waiting" ? (
              <Button onClick={onOpenChat}>{t("call.openChat")}</Button>
            ) : null}
            {state.asking ? <Button onClick={call.here}>{t("call.here")}</Button> : null}
          </div>
        </div>

        <Jobs call={call} />

        <div className="relative flex min-h-20 shrink-0 flex-col items-center justify-end gap-2 px-6 pb-4 text-center">
          {state.you ? (
            <p className="max-w-120 text-subhead text-pretty text-ink-2">
              <span className="sr-only">{t("call.you")}: </span>
              {state.you}
            </p>
          ) : null}
          {state.phase === "hearing" ? (
            <Button onClick={call.finishTurn}>{t("call.doneTalking")}</Button>
          ) : null}
        </div>

        <div className="flex shrink-0 justify-center px-6 pb-4">
          <CallLanguage language={state.language} onChange={call.setLanguage} />
        </div>

        <div className="relative flex shrink-0 items-start justify-center gap-6 px-6 sm:gap-10">
          <Control label={t("call.typeInstead")} onClick={onTypeInstead}>
            <Keyboard aria-hidden className="size-6" />
          </Control>
          <Control
            label={t("call.mute")}
            pressed={state.muted}
            tone="microphone"
            onClick={() => call.mute(!state.muted)}
          >
            {state.muted ? (
              <MicOff aria-hidden className="size-7" />
            ) : (
              <Mic aria-hidden className="size-7" />
            )}
          </Control>
          <Control label={t("call.end")} tone="danger" onClick={call.end}>
            <PhoneOff aria-hidden className="size-6" />
          </Control>
        </div>
      </div>
      {voiceOpen ? (
        <VoiceSheet
          open={voiceOpen}
          onOpenChange={setVoiceOpen}
          botId={botId}
          name={name}
          hue={hue}
        />
      ) : null}
    </dialog>
  );
}

/** The long requests the Bot works on beside the call, numbered as the person can name them. */
function Jobs({ call: { jobs, stopJob } }: { call: BotCall }) {
  const { t } = useTranslation();
  const [stopping, setStopping] = useState<string | null>(null);
  if (jobs.length === 0) return null;
  return (
    <section
      aria-label={t("call.jobs.title")}
      className="mx-5 max-h-48 w-[calc(100%-40px)] max-w-100 shrink-0 self-center overflow-y-auto rounded-2xl bg-elevated py-1 ps-4 pe-1 shadow-card"
    >
      <ol>
        {jobs.map((job, index) => {
          const name = jobName(job.goal);
          return (
            <li key={job.id} data-call-job className="flex min-h-11 items-center gap-3">
              <span aria-hidden className="shrink-0 text-footnote text-ink-2 tabular-nums">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-subhead">{name}</span>
              <IconButton
                label={t("call.jobs.stop", { name })}
                disabled={stopping === job.id}
                onClick={(event) => {
                  // The row goes away with its button, so the call itself takes the focus.
                  event.currentTarget.closest("dialog")?.focus();
                  setStopping(job.id);
                  void stopJob(job.id).finally(() => setStopping(null));
                }}
              >
                <Square aria-hidden />
              </IconButton>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The call's time, stopped when it ends. */
function Clock({ state }: { state: CallState }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (state.endedAt !== null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [state.endedAt]);
  const at = state.endedAt ?? now;
  return (
    <span className="text-footnote text-ink-2 tabular-nums">{callClock(at - state.startedAt)}</span>
  );
}

/** The Bot's sentence, each word lighting up in time with its voice. */
function SpokenSentence({ text, call }: { text: string; call: BotCall }) {
  const words = text.split(/\s+/).filter(Boolean);
  const [lit, setLit] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setLit(words.length);
      return;
    }
    let frame = 0;
    const tick = () => {
      const player = call.player.current;
      const duration = player?.current?.duration ?? 0;
      const share = duration > 0 ? (player?.position ?? 0) / duration : 1;
      setLit(Math.min(words.length, Math.ceil(share * words.length)));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [call.player, words.length]);
  return (
    <p className="text-title font-medium text-balance">
      {words.map((word, index) => (
        <span key={index} className="call-word" data-lit={index < lit || undefined}>
          {word}{" "}
        </span>
      ))}
    </p>
  );
}

function Problem({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div role="alert" className="flex max-w-100 flex-col items-center gap-3">
      <p className="text-subhead text-pretty text-ink-2">{text}</p>
      {children}
    </div>
  );
}

function Control({
  label,
  onClick,
  pressed,
  tone = "plain",
  children,
}: {
  label: string;
  onClick: () => void;
  pressed?: boolean;
  /** The microphone is the call's main control: larger, and lime while it hears the person. */
  tone?: "plain" | "microphone" | "danger";
  children: ReactNode;
}) {
  const look =
    tone === "danger"
      ? "size-14 bg-danger text-danger-ink"
      : tone === "microphone"
        ? `size-18 ${pressed ? "bg-ink text-bg" : "bg-highlight text-highlight-ink"}`
        : `size-14 ${pressed ? "bg-ink text-bg" : "bg-elevated text-ink shadow-card"}`;
  return (
    <div className="flex w-20 flex-col items-center gap-2">
      {/* The microphone's height for every control, so their names sit on one line. */}
      <span className="grid h-18 place-items-center">
        <button
          type="button"
          onClick={onClick}
          aria-label={label}
          title={label}
          {...(pressed === undefined ? {} : { "aria-pressed": pressed })}
          data-call-control={tone === "danger" ? "end" : undefined}
          className={`pressable grid place-items-center rounded-full ${look}`}
        >
          {children}
        </button>
      </span>
      <span aria-hidden className="text-center text-caption text-ink-2">
        {label}
      </span>
    </div>
  );
}
