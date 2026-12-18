import { computerChip } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Monitor } from "lucide-react";

import { orpc } from "@/utils/orpc";

import { PAGE_VIEWER } from "./screen-stream";

/**
 * The sign of a Bot's computer in its chat header: shown only while the computer is on or being
 * set up, and it opens the computer's page. A computer that is off or absent shows nothing.
 */
export function ComputerChip({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const status = useQuery({
    ...orpc.computer.status.queryOptions({ input: { botId, viewer: PAGE_VIEWER } }),
    meta: { ownErrorState: true },
    refetchInterval: 5000,
  });
  const chip = status.data ? computerChip(status.data) : null;
  if (!chip) return null;
  return (
    <Link
      to="/bots/$botId/computer"
      params={{ botId }}
      className={`pressable relative inline-flex h-7 max-w-full items-center gap-1.5 rounded-full px-2.5 text-caption font-medium before:absolute before:-inset-y-2 before:inset-x-0 ${chip.yours ? "bg-accent-soft text-ink" : "bg-fill-2 text-ink-2"}`}
    >
      <Monitor className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{t(chip.key)}</span>
    </Link>
  );
}
