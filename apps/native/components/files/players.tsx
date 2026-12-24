import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { useEvent } from "expo";
import { useVideoPlayer, type VideoPlayer, type VideoSource, VideoView } from "expo-video";
import { Pause, Play } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

/** How far one step of a screen reader moves a recording, in seconds. */
const STEP = 10;

const clock = (seconds: number) => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** Says so when the phone cannot play the file. */
function useBroken(player: VideoPlayer, onBroken: () => void) {
  const { status } = useEvent(player, "statusChange", { status: player.status });
  useEffect(() => {
    if (status === "error") onBroken();
  }, [status, onBroken]);
  return status;
}

/** A video with the system's own controls, full screen included. */
export function VideoReader({
  source,
  name,
  onBroken,
}: {
  source: VideoSource;
  name: string;
  onBroken: () => void;
}) {
  const player = useVideoPlayer(source);
  useBroken(player, onBroken);
  return (
    <View className="overflow-hidden rounded-xl bg-fill-1">
      <VideoView
        testID="video"
        accessibilityLabel={name}
        player={player}
        nativeControls
        contentFit="contain"
        style={{ width: "100%", aspectRatio: 16 / 9 }}
      />
    </View>
  );
}

/** A recording: play, how far it is, and a line to press for another place in it. */
export function AudioReader({
  source,
  name,
  onBroken,
}: {
  source: VideoSource;
  name: string;
  onBroken: () => void;
}) {
  const { t } = useTranslation();
  const player = useVideoPlayer(source, (made) => {
    made.timeUpdateEventInterval = 0.25;
  });
  const status = useBroken(player, onBroken);
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing });
  const time = useEvent(player, "timeUpdate");
  const [width, setWidth] = useState(0);
  const length = status === "readyToPlay" ? player.duration : 0;
  const at = time?.currentTime ?? 0;
  const share = length > 0 ? Math.min(1, at / length) : 0;
  const toggle = () => {
    if (isPlaying) return player.pause();
    if (length > 0 && at >= length - 0.25) player.replay();
    player.play();
  };
  return (
    <View testID="audio" className="flex-row items-center gap-3 rounded-xl bg-fill-1 p-3">
      <IconButton
        testID="audio-play"
        variant="primary"
        icon={isPlaying ? Pause : Play}
        label={isPlaying ? t("chat.goal.pause") : t("chat.replyFile.play", { name })}
        onPress={toggle}
      />
      <View className="flex-1">
        <Pressable
          accessibilityRole="adjustable"
          accessibilityLabel={t("phone.files.seek", { name })}
          accessibilityValue={{ text: `${clock(at)} / ${clock(length)}` }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={({ nativeEvent }) =>
            player.seekBy(nativeEvent.actionName === "increment" ? STEP : -STEP)
          }
          onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
          onPress={({ nativeEvent }) => {
            if (width > 0 && length > 0)
              player.currentTime = (nativeEvent.locationX / width) * length;
          }}
          className="h-11 justify-center"
        >
          <View pointerEvents="none" className="h-1.5 overflow-hidden rounded-full bg-fill-2">
            <View style={{ width: `${share * 100}%` }} className="h-full rounded-full bg-accent" />
          </View>
        </Pressable>
        <View accessible={false} className="flex-row justify-between">
          <Text size="caption" tone="ink-2">
            {clock(at)}
          </Text>
          <Text size="caption" tone="ink-2">
            {clock(length)}
          </Text>
        </View>
      </View>
    </View>
  );
}
