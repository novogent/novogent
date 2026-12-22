import { fileRefKey } from "@novogent/api/schemas/file-ref";
import { callClock } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { client } from "@/utils/orpc";

import { stopReading } from "./read-aloud";

type Phase = "idle" | "loading" | "playing" | "paused";

/** Bars the note draws; how many have played shows how far it is. */
const BARS = 26;

// One voice note plays at a time on the whole page: starting one pauses the one before.
let playing: HTMLAudioElement | null = null;

/** Pauses whatever voice note is playing, before a call or Read aloud takes the speaker. */
export function pauseVoiceNotes(): void {
  playing?.pause();
  playing = null;
}

const finite = (value: number) => (Number.isFinite(value) ? value : 0);

/** The same bar heights for the same recording on every render and every device. */
function barsOf(path: string): number[] {
  let seed = 0;
  for (const char of path) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  return Array.from({ length: BARS }, (_, index) => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const wave = 0.5 + 0.5 * Math.sin(index / 2.2);
    return 0.25 + 0.75 * (0.6 * wave + 0.4 * ((seed >>> 16) / 65535));
  });
}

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
  const bars = useRef(barsOf(fileRefKey(path))).current;

  useEffect(
    () => () => {
      if (playing === audio.current) playing = null;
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
    stopReading();
    if (playing && playing !== element) playing.pause();
    playing = element;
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
      className={`inline-flex h-14 w-64 max-w-full items-center gap-2.5 rounded-xl pr-4 pl-1.5 ${mine ? "bg-accent-soft" : "bg-fill-1"}`}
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
            className={`w-[3px] shrink-0 rounded-full transition-colors ${index / BARS < played ? "bg-accent" : "bg-ink-3"}`}
          />
        ))}
      </span>
      <span className="w-9 shrink-0 text-right text-footnote text-ink-2 tabular-nums">{shown}</span>
    </div>
  );
}
