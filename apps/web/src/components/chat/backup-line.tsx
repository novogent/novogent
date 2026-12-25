import type { BackupReply } from "@novogent/api/schemas/backup-replies";
import { prettyModel } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@novogent/ui/components/popover";
import { cn } from "@novogent/ui/lib/utils";
import { Shuffle } from "lucide-react";

const line = "flex min-h-11 max-w-full items-center gap-2 text-start text-footnote text-ink-2";

/**
 * Which backup model writes or wrote a reply, and why the Bot's own did not. For whoever may change
 * the model the line opens its picker; anybody else reads what a backup is and when it ends.
 */
export function BackupLine({
  backup,
  live,
  botName,
  onModel,
}: {
  backup: BackupReply;
  live: boolean;
  botName: string;
  onModel?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const names = { model: prettyModel(backup.model), usual: prettyModel(backup.usual) };
  if (names.model === names.usual) return null;
  const words = t(`chat.backup.${live ? "live" : "done"}.${backup.reason ?? "silent"}`, names);
  const shown = (
    <>
      <Shuffle aria-hidden className="size-3.5 shrink-0" />
      <span className="text-pretty">{words}</span>
    </>
  );
  if (live)
    return (
      <p role="status" data-backup="live" className={line}>
        {shown}
      </p>
    );
  const pressed = cn("pressable self-start rounded-xl", line);
  if (onModel)
    return (
      <button type="button" data-backup="done" onClick={onModel} className={pressed}>
        {shown}
        <span className="sr-only">{t("chat.failure.model")}</span>
      </button>
    );
  return (
    <Popover>
      <PopoverTrigger data-backup="done" className={pressed}>
        {shown}
      </PopoverTrigger>
      <PopoverContent className="max-w-80 p-4">
        <PopoverTitle className="text-subhead font-semibold">{t("chat.backup.title")}</PopoverTitle>
        <p className="mt-1 text-subhead text-pretty text-ink-2">
          {t("chat.backup.explain", { name: botName, usual: names.usual })}
        </p>
      </PopoverContent>
    </Popover>
  );
}
