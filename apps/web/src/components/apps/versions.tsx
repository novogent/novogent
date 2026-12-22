import type { AppSummary } from "@novogent/api/schemas/apps";
import { useTranslation } from "@novogent/i18n";
import { Button, iconButtonVariants } from "@novogent/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@novogent/ui/components/dropdown-menu";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useRosterWords } from "@/components/roster/words";
import { Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";
import { client, orpc } from "@/utils/orpc";

/**
 * Which version of an app a screen shows: its newest one, which follows each publish, until the
 * person picks an earlier one to look at. Another app starts at its newest.
 */
export function useShownVersion(app: Pick<AppSummary, "name" | "version"> | undefined) {
  const [picked, setPicked] = useState<{ app: string; version: string } | null>(null);
  const earlier =
    app && picked?.app === app.name && picked.version !== app.version ? picked.version : null;
  return {
    earlier,
    show: (version: string | null) =>
      setPicked(app && version !== null ? { app: app.name, version } : null),
  };
}

/** The app's versions by when they were published and by whom, the newest first. */
export function AppVersions({
  app,
  earlier,
  onShow,
  size,
}: {
  app: AppSummary;
  earlier: string | null;
  onShow: (version: string | null) => void;
  size: "sm" | "lg";
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const botName = useBotNames();
  const history = useQuery({
    ...orpc.apps.history.queryOptions({ input: { name: app.name } }),
    meta: { ownErrorState: true },
  });
  const versions = history.data?.filter((version) => !version.removed).toReversed() ?? [];
  if (versions.length < 2) return null;
  const label = t("apps.version.pick", { app: app.title });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={label}
        title={label}
        data-action="app-versions"
        className={iconButtonVariants({ variant: size === "lg" ? "raised" : undefined, size })}
      >
        <History aria-hidden strokeWidth={1.85} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={earlier ?? app.version}
          onValueChange={(next: string) => onShow(next === app.version ? null : next)}
        >
          <DropdownMenuLabel>{t("apps.version.title")}</DropdownMenuLabel>
          {versions.map(({ id, at, by }) => (
            <DropdownMenuRadioItem key={id} value={id} data-app-version={id}>
              <span className="block truncate">
                {id === app.version
                  ? t("apps.version.newest", { when: words.time(at, Date.now()) })
                  : words.time(at, Date.now())}
              </span>
              <span className="block truncate text-footnote text-ink-2">
                {by.kind === "bot" && by.id ? botName(by.id) : (by.name ?? t("apps.someone"))}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Over an earlier version: what it is, the way back to the newest, and putting this one back. */
export function EarlierVersion({
  app,
  version,
  onNewest,
}: {
  app: AppSummary;
  version: string;
  onNewest: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const restore = useMutation({
    mutationFn: () => client.apps.restore({ name: app.name, version }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: orpc.apps.key() });
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      onNewest();
      toast(t("apps.version.restored", { app: app.title }));
    },
    onError: () => toast.error(t("apps.version.restoreFailed")),
  });
  return (
    <Notice data-earlier-version={version} icon={<History />} className="flex-none">
      <p>{t("apps.version.earlier")}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {app.access.publishes ? (
          <Button
            variant="primary"
            size="sm"
            data-action="restore-version"
            busy={restore.isPending}
            onClick={() => restore.mutate()}
          >
            {t("apps.version.restore")}
          </Button>
        ) : null}
        <Button size="sm" data-action="newest-version" onClick={onNewest}>
          {t("apps.version.showNewest")}
        </Button>
      </div>
    </Notice>
  );
}
