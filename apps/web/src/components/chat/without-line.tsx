import type { MissingPart } from "@novogent/api/schemas/missing-parts";
import { missingGroups, type MissingGroup } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { Unplug } from "lucide-react";

import { useBotRights } from "@/components/bot-page/rights";

const line = "flex min-h-11 max-w-full items-center gap-2 text-start text-footnote text-ink-2";

/**
 * Over a reply: which connections, or the memory, did not answer while the Bot wrote it. The line
 * opens the connection, or the memory's page, for whoever may do something there.
 */
export function WithoutLines({
  parts,
  botId,
  botName,
  memorySaid,
}: {
  parts: readonly MissingPart[];
  botId: string;
  botName: string;
  /** The line over the message box says that memory is silent. */
  memorySaid: boolean;
}) {
  const groups = missingGroups(parts, memorySaid);
  if (groups.length === 0) return null;
  const single = parts.length === 1 ? (parts[0]?.name ?? null) : null;
  return (
    <div className="flex flex-col items-start" data-without>
      {groups.map((group) => (
        <WithoutLine
          key={group.why}
          group={group}
          botId={botId}
          botName={botName}
          connection={single}
        />
      ))}
    </div>
  );
}

function WithoutLine({
  group: { why, connections, memory },
  botId,
  botName,
  connection,
}: {
  group: MissingGroup;
  botId: string;
  botName: string;
  /** The one connection the reply missed, which the link opens at once. */
  connection: string | null;
}) {
  const { t, i18n } = useTranslation();
  const { may } = useBotRights(botId);
  const named = memory ? [...connections, t("chat.without.memory")] : connections;
  const words = t(`chat.without.${why}`, {
    count: named.length,
    parts: new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(named),
    name: botName,
  });
  const shown = (
    <>
      <Unplug aria-hidden className="size-3.5 shrink-0" />
      <span className="text-pretty">{words}</span>
    </>
  );
  const pressed = cn("pressable rounded-xl", line);
  if (connections.length > 0 && may("manage"))
    return (
      <Link
        to="/bots/$botId/connections"
        params={{ botId }}
        search={connection ? { connection } : {}}
        data-without-line={why}
        className={pressed}
      >
        {shown}
      </Link>
    );
  if (connections.length === 0 && may("owner"))
    return (
      <Link to="/settings/memory" data-without-line={why} className={pressed}>
        {shown}
      </Link>
    );
  return (
    <p data-without-line={why} className={line}>
      {shown}
    </p>
  );
}
