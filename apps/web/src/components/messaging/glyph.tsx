import { MessageCircle, MessageSquare, Send, type LucideIcon } from "lucide-react";

const ICONS: Record<string, LucideIcon> = { telegram: Send, whatsapp: MessageCircle };

/** The icon a messaging platform is shown with; a plugin's platform gets a plain bubble. */
export function platformIcon(platform: string): LucideIcon {
  return ICONS[platform] ?? MessageSquare;
}

/** A platform's icon in a small round chip, for the corner of a Bot's face. */
export function PlatformBadge({ platform, size }: { platform: string; size: number }) {
  const Icon = platformIcon(platform);
  return (
    <span
      aria-hidden
      className="grid place-items-center rounded-full bg-accent text-accent-ink ring-2 ring-bg"
      style={{ width: size, height: size }}
    >
      <Icon style={{ width: size * 0.56, height: size * 0.56 }} strokeWidth={2.25} />
    </span>
  );
}
