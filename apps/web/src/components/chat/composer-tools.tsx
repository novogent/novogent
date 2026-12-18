import type { AskFirstState } from "@novogent/api/schemas/chat";
import { appsTileNote } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { LayoutGrid, ShieldOff } from "lucide-react";

import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "@/components/shell/menu";
import { orpc } from "@/utils/orpc";

const chip =
  "pressable relative inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-footnote text-ink hover:bg-fill-2 data-popup-open:bg-fill-2 pointer-coarse:h-11 [&_svg]:size-4";

/**
 * Whether the Bot asks before a risky step in this chat, as radio items for the composer's "+"
 * menu; when the company turned asking off for every Bot they say so and cannot switch.
 */
export function AskFirstItems({
  state,
  name,
  onChange,
}: {
  state: AskFirstState | null;
  name: string;
  onChange: (on: boolean) => void;
}) {
  const { t } = useTranslation();
  if (state === null) return null;
  const asks = state === "on";
  return (
    <>
      <MenuSeparator />
      <MenuRadioGroup
        value={asks ? "on" : "off"}
        onValueChange={(value) => {
          if ((value === "on") !== asks) onChange(value === "on");
        }}
      >
        <MenuLabel>{t("chat.composer.askFirst.label")}</MenuLabel>
        <MenuRadioItem value="on" data-ask="on" disabled={state === "everywhere-off"}>
          {t("chat.composer.askFirst.ask")}
        </MenuRadioItem>
        <MenuRadioItem value="off" data-ask="off" disabled={state === "everywhere-off"}>
          {t("chat.composer.askFirst.go")}
        </MenuRadioItem>
      </MenuRadioGroup>
      <p className="px-3 pt-1 pb-2 text-footnote text-ink-2">
        {state === "everywhere-off"
          ? t("asks.stopAsking.everywhereBody", { name })
          : t("chat.composer.askFirst.thisChat")}
      </p>
    </>
  );
}

/**
 * The chip a wide composer shows while the Bot goes ahead without asking, the exception worth
 * seeing at once; it opens the same choice as "+". While the Bot asks first nothing shows.
 */
export function AskFirstChip({
  state,
  name,
  onChange,
}: {
  state: AskFirstState | null;
  name: string;
  onChange: (on: boolean) => void;
}) {
  const { t } = useTranslation();
  if (state === null || state === "on") return null;
  return (
    <Menu>
      <MenuTrigger data-chip="ask-first" data-asks={state} className={chip}>
        <ShieldOff aria-hidden className="shrink-0 text-warning" />
        <span className="sr-only">{t("chat.composer.askFirst.label")}: </span>
        <span className="max-sm:sr-only">{t("asks.stopAsking.chip")}</span>
      </MenuTrigger>
      <MenuContent side="top" align="start" className="max-w-80">
        <AskFirstItems state={state} name={name} onChange={onChange} />
      </MenuContent>
    </Menu>
  );
}

/** The Bot's apps: whether a sign-in it started still waits, and how many are on, from one query. */
export function useAppsNote(botId: string): { label: string; waiting: boolean } | null {
  const { t } = useTranslation();
  const summary = useQuery({
    ...orpc.apps.summary.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  if (summary.isError || summary.data?.available === false) return null;
  const note = summary.data ? appsTileNote(summary.data) : null;
  return {
    label: note
      ? t("chat.composer.apps", {
          state: note.key === "apps.tile.on" ? t(note.key, { count: note.count }) : t(note.key),
        })
      : t("apps.tile.label"),
    waiting: note?.key === "apps.tile.connecting",
  };
}

/** The "+" menu's way to the Bot's apps, saying how many are on or that a sign-in waits. */
export function AppsItem({ botId, label }: { botId: string; label: string }) {
  const navigate = useNavigate();
  return (
    <MenuItem
      data-composer="apps"
      icon={<LayoutGrid aria-hidden />}
      onClick={() => void navigate({ to: "/bots/$botId/apps", params: { botId } })}
    >
      {label}
    </MenuItem>
  );
}
