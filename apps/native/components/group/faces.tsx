import type { BotFaceState } from "@novogent/tokens";
import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { BotFace } from "@/components/bot-face";
import { FaceStack as Stack } from "@/components/roster/group-row";

interface Face {
  id: string;
  hue?: number;
  state?: BotFaceState;
}

/** A group's face: up to three members' faces in one square. */
export function FaceStack({ faces, size }: { faces: readonly { id: string }[]; size: number }) {
  return <Stack ids={faces.map(({ id }) => id)} size={size} />;
}

/**
 * The members side by side, a little overlapping. The one who has the floor steps forward and the
 * others make room.
 */
export function FaceRow({
  faces,
  size,
  speaking = null,
}: {
  faces: readonly Face[];
  size: number;
  speaking?: string | null;
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="flex-row items-center"
    >
      {faces.map((member, index) => (
        <Step
          key={member.id}
          scale={speaking === null ? 1 : member.id === speaking ? 1.12 : 0.92}
          style={{
            marginStart: index === 0 ? 0 : -size * 0.28,
            zIndex: member.id === speaking ? faces.length : faces.length - index,
          }}
        >
          <BotFace botId={member.id} hue={member.hue} size={size} state={member.state ?? "idle"} />
        </Step>
      ))}
    </View>
  );
}

function Step({
  scale,
  style,
  children,
}: {
  scale: number;
  style: { marginStart: number; zIndex: number };
  children: React.ReactNode;
}) {
  const still = useReducedMotion();
  const at = useSharedValue(scale);
  useEffect(() => {
    at.value = still ? 1 : withSpring(scale, { duration: 280, dampingRatio: 0.8 });
  }, [at, scale, still]);
  const moved = useAnimatedStyle(() => ({ transform: [{ scale: at.value }] }));
  return <Animated.View style={[style, moved]}>{children}</Animated.View>;
}
