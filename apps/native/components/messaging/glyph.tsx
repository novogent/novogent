import { type LucideIcon, MessageCircle, MessageSquare, Send } from "lucide-react-native";
import { View } from "react-native";
import { useCSSVariable } from "uniwind";

const ICONS: Record<string, LucideIcon> = { telegram: Send, whatsapp: MessageCircle };

/** The icon a messaging platform is shown with; a plugin's platform gets a plain bubble. */
export function platformIcon(platform: string): LucideIcon {
  return ICONS[platform] ?? MessageSquare;
}

/** A platform's icon in a small round chip, for the corner of a Bot's face. */
export function PlatformBadge({ platform, size }: { platform: string; size: number }) {
  const Drawing = platformIcon(platform);
  return (
    <View
      accessible={false}
      style={{ width: size + 4, height: size + 4 }}
      className="items-center justify-center rounded-full border-2 border-bg bg-accent"
    >
      <Drawing
        size={size * 0.56}
        strokeWidth={2.25}
        color={String(useCSSVariable("--color-accent-ink"))}
      />
    </View>
  );
}
