import type {
  ChannelId,
  ChannelSetups,
  MessagingOverview,
  Platform,
} from "@novogent/api/schemas/messaging";
import { channelStatus, telegramActive, whatsAppActive } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { ListGroup } from "@/components/settings/list";

import { platformIcon } from "./glyph";
import { CHANNEL_NAMES, useMessagingWords } from "./parts";

/** Telegram and WhatsApp, each opening its own guided setup or status. */
export function ChannelList({
  botId,
  name,
  overview,
  setups,
}: {
  botId: string;
  name: string;
  overview: MessagingOverview;
  setups: ChannelSetups | null;
}) {
  const { t } = useTranslation();
  const words = useMessagingWords();
  const line = (id: ChannelId) => {
    if (id === "telegram" && telegramActive(setups?.telegram)) return t("messaging.tile.waiting");
    if (id === "whatsapp" && whatsAppActive(setups?.whatsapp)) return t("messaging.tile.linking");
    const phase = id === "telegram" ? setups?.telegram?.phase : setups?.whatsapp?.phase;
    if (phase === "failed" || phase === "expired") return t("messaging.tile.unfinished");
    return words.channel(overview.channels[id]);
  };
  return (
    // ListGroup with hand-made rows: each row's link carries a search param and `data-channel`.
    <ListGroup title={t("messaging.channels", { name })}>
      {(["telegram", "whatsapp"] as const).map((id) => (
        <PlatformRow
          key={id}
          botId={botId}
          id={id}
          search={{ channel: id }}
          title={CHANNEL_NAMES[id]}
          line={line(id)}
          on={channelStatus(overview.channels[id]).tone === "on"}
        />
      ))}
    </ListGroup>
  );
}

/** Every other platform Hermes offers the Bot; the ones in use first, then Hermes's order. */
export function PlatformList({ botId, platforms }: { botId: string; platforms: Platform[] }) {
  const { t } = useTranslation();
  const words = useMessagingWords();
  if (platforms.length === 0) return null;
  const inUse = (platform: Platform) => platform.state !== "off" || platform.configured;
  const ordered = [...platforms.filter(inUse), ...platforms.filter((one) => !inUse(one))];
  return (
    <ListGroup title={t("messaging.more")}>
      {ordered.map((platform) => (
        <PlatformRow
          key={platform.id}
          botId={botId}
          id={platform.id}
          search={{ platform: platform.id }}
          title={platform.name}
          line={words.channel(platform)}
          on={channelStatus(platform).tone === "on"}
        />
      ))}
    </ListGroup>
  );
}

function PlatformRow({
  botId,
  id,
  search,
  title,
  line,
  on,
}: {
  botId: string;
  id: string;
  search: { channel: ChannelId } | { platform: string };
  title: string;
  line: ReactNode;
  on: boolean;
}) {
  const Icon = platformIcon(id);
  return (
    <li className="not-first:separator-t">
      <Link
        to="/bots/$botId/messaging"
        params={{ botId }}
        search={search}
        {...("channel" in search ? { "data-channel": id } : { "data-platform": id })}
        className="flex min-h-16 w-full items-center gap-3.5 px-4 py-3 text-start transition-colors select-none hover:bg-fill-2 focus-visible:-outline-offset-2 active:bg-fill-2"
      >
        <span className="relative">
          <span className="grid size-9 place-items-center rounded-md bg-accent-soft text-ink">
            <Icon className="size-5" strokeWidth={2} aria-hidden />
          </span>
          {on ? (
            <span
              aria-hidden
              className="absolute -end-0.5 -bottom-0.5 size-2.5 rounded-full bg-success ring-2 ring-bg"
            />
          ) : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-medium">{title}</span>
          <span className="block truncate text-footnote text-ink-2">{line}</span>
        </span>
        <ChevronRight className="-me-1 size-4.5 shrink-0 text-ink-3" strokeWidth={2} aria-hidden />
      </Link>
    </li>
  );
}
