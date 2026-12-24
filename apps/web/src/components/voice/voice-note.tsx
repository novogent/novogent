import { callClock, claimSpeaker, leaveSpeaker, NOTE_BARS, voiceNoteBars } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { client } from "@/utils/orpc";

type Phase = "idle" | "loading" | "playing" | "paused";

const finite = (value: number) => (Number.isFinite(value) ? value : 0);

/**
 * A voice note in the chat, the person's or the Bot's: play and pause, how far it has played and
 * how long it is. The recording is fetched on the first play, so a long thread loads no audio.
 */
export function VoiceNote({
  botId,
  path,
  mine = false,
}: {
  botId: string;
  path: string;
  mine?: boolean;
}) {
  const { t } = useTranslation();
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = useRef<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [time, setTime] = useState({ at: 0, length: 0 });
  const bars = useRef(voiceNoteBars(path)).current;

  useEffect(
    () => () => {
      leaveSpeaker(audio.current);
      audio.current?.pause();
      if (url.current) URL.revokeObjectURL(url.current);
    },
    [],
  );

  const load = async (): Promise<HTMLAudioElement | null> => {
    if (audio.current) return audio.current;
    setPhase("loading");
    try {
      const file = await client.files.audio({ botId, path });
      url.current = URL.createObjectURL(new Blob([await file.arrayBuffer()], { type: file.type }));
    } catch {
      setPhase("idle");
      toast.error(t("voice.note.failed"), { id: "voice-note" });
      return null;
    }
    const element = new Audio(url.current);
    const sync = () =>
      setTime({ at: finite(element.currentTime), length: finite(element.duration) });
    element.onloadedmetadata = sync;
    element.ontimeupdate = sync;
    element.onplay = () => setPhase("playing");
    element.onpause = () => setPhase("paused");
    element.onended = () => {
      element.currentTime = 0;
      sync();
    };
    audio.current = element;
    return element;
  };

  const toggle = async () => {
    if (phase === "loading") return;
    if (phase === "playing") {
      audio.current?.pause();
      return;
    }
    // Inside the tap: phones only play audio a tap started.
    const element = audio.current ?? (await load());
    if (!element) return;
    claimSpeaker(element);
    await element.play().catch(() => {
      setPhase("paused");
      toast.error(t("voice.note.failed"), { id: "voice-note" });
    });
  };

  const played = time.length > 0 ? time.at / time.length : 0;
  const shown = phase === "idle" ? null : callClock((time.at > 0 ? time.at : time.length) * 1000);
  const label = phase === "playing" ? t("voice.note.pause") : t("voice.note.play");
  return (
    <div
      role="group"
      aria-label={t("voice.note.label")}
      data-voice-note={phase}
      className={`inline-flex h-14 w-64 max-w-full items-center gap-2.5 rounded-xl pe-4 ps-1.5 ${mine ? "bg-accent-soft" : "bg-fill-1"}`}
    >
      <IconButton
        variant="primary"
        onClick={() => void toggle()}
        label={label}
        aria-busy={phase === "loading" || undefined}
        className="[&_svg]:size-5"
      >
        {phase === "loading" ? (
          <Spinner />
        ) : phase === "playing" ? (
          <Pause aria-hidden className="fill-current" />
        ) : (
          <Play aria-hidden className="translate-x-px fill-current" />
        )}
      </IconButton>
      <span aria-hidden className="flex h-7 min-w-0 flex-1 items-center gap-[2px] overflow-hidden">
        {bars.map((height, index) => (
          <span
            key={index}
            style={{ height: `${Math.round(height * 100)}%` }}
            className={`w-[3px] shrink-0 rounded-full transition-colors ${index / NOTE_BARS < played ? "bg-accent" : "bg-ink-3"}`}
          />
        ))}
      </span>
      <span className="w-9 shrink-0 text-end text-footnote text-ink-2 tabular-nums">{shown}</span>
    </div>
  );
}
