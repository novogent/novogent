import {
  callClock,
  claimSpeaker,
  leaveSpeaker,
  nameOf,
  NOTE_BARS,
  voiceNoteBars,
} from "@novogent/core";
import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { Pause, Play } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useCSSVariable } from "uniwind";

import { saveBlob } from "@/components/files/shared";
import { NotePlayback, NoteTooLong, readNote } from "@/lib/audio-note";
import { openedFile, removeTemporary } from "@/lib/temporary-files";

type Phase = "idle" | "loading" | "playing" | "paused";

const SPEEDS = [1, 1.5, 2] as const;
/** How often the bars and the time move on. */
const TICK_MS = 200;

/**
 * A voice note in the chat, the person's or the Bot's: play and pause, how far it has played, how
 * long it is and how fast it plays. The recording is fetched on the first play, so a long thread
 * loads no audio, and its file leaves the phone once it is read.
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
  const { t, i18n } = useTranslation();
  const { client, tell } = useApi();
  const spinner = useCSSVariable("--color-accent-ink");
  const note = useRef<NotePlayback | null>(null);
  const gone = useRef(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [time, setTime] = useState({ at: 0, length: 0 });
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      leaveSpeaker(note.current);
      note.current?.pause();
    };
  }, []);
  useEffect(() => {
    if (phase !== "playing") return;
    const timer = setInterval(() => {
      const playing = note.current;
      if (playing) setTime({ at: playing.at, length: playing.length });
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [phase]);

  const load = async (): Promise<NotePlayback | null> => {
    setPhase("loading");
    try {
      const file = await openedFile(
        nameOf(path),
        saveBlob((signal) => client.files.audio({ botId, path }, { signal })),
      );
      const made = new NotePlayback(
        await readNote(file.uri).finally(() => removeTemporary(file.uri)),
      );
      if (gone.current) return null;
      made.onStop = () => {
        if (gone.current) return;
        setPhase("paused");
        setTime({ at: made.at, length: made.length });
      };
      note.current = made;
      return made;
    } catch (error) {
      if (gone.current) return null;
      setPhase("idle");
      tell({
        tone: "error",
        text: t(error instanceof NoteTooLong ? "phone.voice.tooLong" : "voice.note.failed"),
      });
      return null;
    }
  };
  const play = (playing: NotePlayback, at: number) => {
    claimSpeaker(playing);
    if (playing.play(at)) {
      setPhase("playing");
      setTime({ at: playing.at, length: playing.length });
      return;
    }
    setPhase("paused");
    tell({ tone: "error", text: t("voice.note.failed") });
  };
  const toggle = async () => {
    if (phase === "loading") return;
    if (phase === "playing") return note.current?.pause();
    const playing = note.current ?? (await load());
    if (playing) play(playing, speed);
  };
  const faster = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 1;
    setSpeed(next);
    if (phase === "playing" && note.current) play(note.current, next);
  };

  const played = time.length > 0 ? time.at / time.length : 0;
  const shown = callClock((time.at > 0 ? time.at : time.length) * 1000);
  const rate = `${new Intl.NumberFormat(i18n.language).format(speed)}×`;
  return (
    <View
      testID="voice-note"
      accessibilityLabel={t("voice.note.label")}
      className={`min-h-14 w-72 max-w-full flex-row items-center gap-2.5 self-start rounded-xl ps-1.5 pe-2 ${
        mine ? "bg-accent-soft" : "bg-fill-1"
      }`}
    >
      {phase === "loading" ? (
        <View
          accessible
          accessibilityLabel={t("common.loading")}
          className="size-control-md items-center justify-center rounded-full bg-accent"
        >
          <ActivityIndicator size="small" color={String(spinner)} />
        </View>
      ) : (
        <IconButton
          testID="note-play"
          variant="primary"
          icon={phase === "playing" ? Pause : Play}
          label={phase === "playing" ? t("voice.note.pause") : t("voice.note.play")}
          onPress={() => void toggle()}
        />
      )}
      <View className="h-7 flex-1 flex-row items-center gap-0.5 overflow-hidden">
        {voiceNoteBars(path).map((height, index) => (
          <View
            key={index}
            style={{ height: `${Math.round(height * 100)}%` }}
            className={`w-0.75 rounded-full ${index / NOTE_BARS < played ? "bg-accent" : "bg-ink-3"}`}
          />
        ))}
      </View>
      {phase === "idle" || phase === "loading" ? null : (
        <>
          <Text size="footnote" tone="ink-2" style={{ fontVariant: ["tabular-nums"] }}>
            {shown}
          </Text>
          <Pressable
            testID="note-speed"
            accessibilityLabel={t("phone.voice.speed", { speed: rate })}
            onPress={faster}
            className="min-h-control-md min-w-control-md items-center justify-center rounded-full"
          >
            <Text size="footnote" strong>
              {rate}
            </Text>
          </Pressable>
        </>
      )}
    </View>
  );
}
