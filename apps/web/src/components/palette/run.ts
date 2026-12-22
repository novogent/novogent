import { THEMES, parseLanguage, type PaletteTarget, type Theme } from "@novogent/core";
import { languages, useTranslation } from "@novogent/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { toast } from "sonner";

import { useLanguage, useTextSize } from "@/components/settings/preferences";
import { useShell } from "@/components/shell/shell-context";
import { useTheme } from "@/components/theme-provider";
import { leaveSession } from "@/lib/sign-out";
import { client } from "@/utils/orpc";

import { openShortcuts } from "./state";

/** The device's appearance and language as the palette reads and changes them. */
export function usePreferences() {
  const { theme: stored, setTheme } = useTheme();
  const [textSize, setTextSize] = useTextSize();
  const [language, setLanguage] = useLanguage();
  const theme: Theme = THEMES.find((value) => value === stored) ?? "system";
  return { theme, setTheme, textSize, setTextSize, language, setLanguage };
}

/** Does what a palette entry says: opens its page, runs its command. Retrying is the palette's own. */
export function useRunTarget(): (target: Exclude<PaletteTarget, { kind: "retry" }>) => void {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { roster, giveTask, editMenu } = useShell();
  const { setTheme, setTextSize, setLanguage } = usePreferences();

  return useCallback(
    (target) => {
      const nameOf = (botId: string) =>
        roster.rows.find((row) => row.id === botId)?.bot.name ?? botId;
      switch (target.kind) {
        case "page":
          switch (target.page) {
            case "home":
              return void navigate({ to: "/" });
            case "bots":
              return void navigate({ to: "/bots" });
            case "routines":
              return void navigate({ to: "/routines" });
            case "settings":
              return void navigate({ to: "/settings" });
            case "models":
              return void navigate({ to: "/settings/models" });
            case "localModels":
              return void navigate({ to: "/settings/local-models" });
            case "server":
              return void navigate({ to: "/settings/server" });
            case "about":
              return void navigate({ to: "/settings/about" });
            case "invitations":
              return void navigate({ to: "/invitations" });
            case "company":
              return void navigate({ to: "/company" });
            case "policy":
              return void navigate({ to: "/company/policy" });
            case "rules":
              return void navigate({ to: "/company/rules" });
            case "changes":
              return void navigate({ to: "/settings/changes" });
          }
          return;
        case "chat":
          return void navigate({
            to: "/bots/$botId",
            params: { botId: target.botId },
            search: { topic: target.topic, seek: target.seek },
          });
        case "botScreen": {
          const params = { botId: target.botId };
          switch (target.screen) {
            case "about":
              return void navigate({ to: "/bots/$botId/about", params });
            case "routines":
              return void navigate({ to: "/bots/$botId/routines", params });
            case "newRoutine":
              return void navigate({ to: "/bots/$botId/routines", params, search: { new: true } });
            case "memory":
              return void navigate({ to: "/bots/$botId/memory", params });
            case "abilities":
              return void navigate({ to: "/bots/$botId/abilities", params });
            case "connections":
              return void navigate({ to: "/bots/$botId/connections", params });
            case "passwords":
              return void navigate({ to: "/bots/$botId/passwords", params });
          }
          return;
        }
        case "routine":
          return void navigate({
            to: "/bots/$botId/routines/$routineId",
            params: { botId: target.botId, routineId: target.routineId },
          });
        case "giveTask":
          return giveTask();
        case "editMenu":
          return editMenu();
        case "newBot":
          return void navigate({ to: "/bots/new" });
        case "stop": {
          const name = nameOf(target.botId);
          client.bots.stop({ botId: target.botId }).then(
            () => toast(t("palette.stopped", { name })),
            () => toast.error(t("palette.stopFailed", { name })),
          );
          return;
        }
        case "theme":
          return setTheme(target.theme);
        case "textSize":
          return setTextSize(target.size);
        case "language": {
          const language = parseLanguage(target.language, languages);
          if (language) setLanguage(language);
          return;
        }
        case "shortcuts":
          return openShortcuts();
        case "signOut":
          void leaveSession().then(async (result) => {
            if (!result || result.error) {
              toast.error(t("palette.signOutFailed"));
              return;
            }
            queryClient.clear();
            await navigate({ to: "/login", replace: true });
          });
          return;
      }
    },
    [navigate, queryClient, roster.rows, giveTask, editMenu, setTheme, setTextSize, setLanguage, t],
  );
}
