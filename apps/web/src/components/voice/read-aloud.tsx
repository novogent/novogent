import { sentencesOf } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { iconButtonVariants, MainAction } from "@novogent/ui/components/button";
import { Square, Volume2 } from "lucide-react";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";

import { pauseVoiceNotes } from "./voice-note";
import { VoicePlayer } from "./voice-player";
import { VoiceWire } from "./voice-wire";

// One reply reads at a time, on the whole page: starting another, or a call, stops the one before.
let reading: { id: string; player: VoicePlayer; wire: VoiceWire } | null = null;
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of listeners) listener();
};

/** Stops whatever reply is being read aloud. */
export function stopReading(): void {
  if (!reading) return;
  reading.player.close();
  reading.wire.close();
  reading = null;
  changed();
}

function read(
  botId: string,
  id: string,
  sentences: string[],
  onProblem: (problem: string) => void,
): void {
  stopReading();
  pauseVoiceNotes();
  const wire = new VoiceWire(botId);
  // Inside the tap: phones only play audio a tap started.
  const player = new VoicePlayer(wire, { playback: true });
  player.onIdle = () => {
    if (reading?.player === player) stopReading();
  };
  player.onProblem = (problem) => {
    if (reading?.player !== player) return;
    stopReading();
    onProblem(problem);
  };
  reading = { id, player, wire };
  changed();
  for (const sentence of sentences) player.say(sentence);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/**
 * Reads a finished reply or a report out loud in the Bot's voice, sentence by sentence; again stops
 * it. `look`: the quiet icon of a reply's actions, the lime disc and "Listen" under a phone's
 * scorecard (`disc`), a white pill naming the voice on the wide scorecard (`pill`), or a report's
 * main action, the ink pill with its lime disc (`main`).
 */
export function ReadAloudButton({
  botId,
  name,
  id,
  text,
  look = "icon",
}: {
  botId: string;
  name: string;
  id: string;
  text: string;
  look?: "icon" | "disc" | "pill" | "main";
}) {
  const { t } = useTranslation();
  const on = useSyncExternalStore(
    subscribe,
    () => reading?.id === id,
    () => false,
  );
  const label = on ? t("voice.stopReading") : t("voice.readAloud");
  const words = on
    ? t("voice.stopReading")
    : look === "disc"
      ? t("voice.listen")
      : t("voice.listenTo", { name });
  const icon = on ? <Square aria-hidden className="fill-current" /> : <Volume2 aria-hidden />;
  const press = () => {
    if (on) {
      stopReading();
      return;
    }
    const sentences = sentencesOf(text, t("voice.linkWord"));
    if (sentences.length === 0) return;
    read(botId, id, sentences, (problem) =>
      toast.error(
        problem === "notSetUp"
          ? t("voice.problems.cantSpeak", { name })
          : t("voice.problems.notSpoken"),
        { id: "read-aloud" },
      ),
    );
  };

  if (look === "main")
    return (
      <MainAction data-voice="read-aloud" onClick={press} icon={icon}>
        {words}
      </MainAction>
    );
  if (look === "disc")
    return (
      <button
        type="button"
        data-voice="read-aloud"
        onClick={press}
        className="pressable flex h-11 flex-none items-center gap-2 rounded-full ps-1.5 pe-2 text-footnote font-medium hover:bg-fill-1"
      >
        <span
          aria-hidden
          className="grid size-7.5 place-items-center rounded-full bg-highlight text-highlight-ink [&_svg]:size-4"
        >
          {icon}
        </span>
        {words}
      </button>
    );
  if (look === "pill")
    return (
      <button
        type="button"
        data-voice="read-aloud"
        onClick={press}
        className="pressable flex h-9 flex-none items-center gap-1.5 rounded-full bg-elevated ps-2.5 pe-3.5 text-footnote font-medium shadow-card hover:bg-fill-1 [&_svg]:size-4"
      >
        {icon}
        {words}
      </button>
    );
  return (
    <button
      type="button"
      data-voice="read-aloud"
      onClick={press}
      aria-label={label}
      title={label}
      className={iconButtonVariants({ variant: on ? "accent" : "quiet", size: "sm" })}
    >
      {icon}
    </button>
  );
}
