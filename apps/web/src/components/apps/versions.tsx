import type { AppSummary } from "@novogent/api/schemas/apps";
import { useAppChange, useAppVersions, useRestoreApp } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, iconButtonVariants } from "@novogent/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@novogent/ui/components/dropdown-menu";
import { History, X } from "lucide-react";

import { Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

export { useShownVersion } from "@novogent/core/queries";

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
  const versions = useAppVersions(app, useBotNames());
  if (versions.length === 0) return null;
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
          {versions.map(({ id, label, by }) => (
            <DropdownMenuRadioItem key={id} value={id} data-app-version={id}>
              <span className="block truncate">{label}</span>
              <span className="block truncate text-footnote text-ink-2">{by}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Over a page kept past a publish for the words typed in it: that it saves no more, and the new one. */
export function NewerVersion({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <Notice data-newer-version icon={<History />} className="flex-none">
      <p>{t("apps.version.newer")}</p>
      <Button size="sm" data-action="open-newer" className="mt-2" onClick={onOpen}>
        {t("apps.version.openNewer")}
      </Button>
    </Notice>
  );
}

/** Over an app that was published anew while it was open: that it changed, and one press to undo it. */
export function ChangedVersion({
  app,
  quiet,
}: {
  app: AppSummary;
  /** Another line about versions stands here now. */
  quiet: boolean;
}) {
  const { t } = useTranslation();
  const change = useAppChange(app);
  if (!change || quiet) return null;
  return (
    <div
      role="status"
      data-app-changed={app.version}
      className="flex flex-none animate-rise flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-fill-1 px-4 py-2.5 text-footnote text-ink-2"
    >
      <span className="min-w-0 flex-1 basis-48">
        {t("apps.version.changed", { app: app.title })}
      </span>
      <span className="flex items-center gap-2">
        <Button size="sm" data-action="undo-version" busy={change.undoing} onClick={change.undo}>
          {t("apps.version.undo")}
        </Button>
        <IconButton size="sm" label={t("common.close")} onClick={change.close}>
          <X aria-hidden />
        </IconButton>
      </span>
    </div>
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
  const restore = useRestoreApp(app, onNewest);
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
            onClick={() => restore.mutate(version)}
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
