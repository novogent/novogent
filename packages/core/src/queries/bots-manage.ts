import type { Bot } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { type Arrival, profileNameFor } from "../index.ts";
import { useApi } from "./api.ts";
import { type HomeChoiceState, homeOf, usePlacement } from "./bots-home.ts";
import { useRestoreTrash } from "./trash.ts";

/** Whether a Bot can be deleted; the main Bot and each computer's default one stay. */
export const mayDeleteBot = (bot: Pick<Bot, "isDefault" | "profileName">): boolean =>
  !bot.isDefault && bot.profileName !== "default";

/**
 * Makes a copy of a Bot under the next free name, on the computer `choice` names. A Bot of another
 * computer is read first: somebody else may have written what it brings.
 */
export function useBotCopy({
  bot,
  source,
  takenNames,
  choice,
  copied,
  open,
}: {
  bot: Bot;
  /** The Bot as the live roster has it, which names its computer. */
  source: Bot | undefined;
  takenNames: readonly string[];
  choice: HomeChoiceState;
  /** Says that the copy is made. */
  copied: (name: string) => void;
  open: (botId: string) => void;
}) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const queryClient = useQueryClient();
  const pending = usePlacement();
  const [busy, setBusy] = useState(false);
  const [arrival, setArrival] = useState<Arrival | null>(null);
  const from = source && choice.options.get(homeOf(source));
  const sourceReady = !!from && !from.disabled;
  const ready = sourceReady && choice.available && !busy;
  const failed = () =>
    tell({ tone: "error", text: t("botEditor.duplicateFailed", { name: bot.name }) });

  const review = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      setArrival(await client.botAdmin.reviewCopy({ botId: bot.id }));
    } catch {
      failed();
    } finally {
      setBusy(false);
    }
  };

  const duplicate = async (digest?: string) => {
    if (!ready) return;
    setArrival(null);
    setBusy(true);
    try {
      let name = t("botEditor.copyName", { name: bot.name });
      for (let n = 2; takenNames.includes(name); n += 1)
        name = t("botEditor.copyNameN", { name: bot.name, n });
      const profileName = profileNameFor(name, choice.takenProfiles);
      const placement = pending.take(JSON.stringify([choice.home, bot.id]), {
        profileName,
        name,
        hue: hueForBot({ id: profileName }),
      });
      const saved = await client.botAdmin.duplicate({
        home: choice.home,
        botId: bot.id,
        ...placement,
        ...(digest ? { reviewed: digest } : {}),
      });
      pending.clear();
      copied(saved.bot.name);
      await queryClient.invalidateQueries();
      open(saved.bot.id);
    } catch (error) {
      pending.failed(error);
      failed();
    } finally {
      setBusy(false);
    }
  };

  /** Another computer wrote this Bot, so its text is read here before a copy of it runs here. */
  const reviewed = source && homeOf(source) !== "primary" && homeOf(source) !== choice.home;
  return {
    busy,
    ready,
    /** The computer the Bot is on answers. */
    sourceReady,
    /** Why it does not, when that is known. */
    sourceProblem: from?.detail ?? null,
    arrival,
    closeArrival: () => setArrival(null),
    /** Starts the copy, or its reading when it has to be read first. */
    start: () => void (reviewed ? review() : duplicate()),
    accept: (digest: string) => void duplicate(digest),
  };
}

/**
 * Deletes a Bot with everything of its own, which the notice's Undo and the Deleted page bring back
 * for 30 days; `gone` leaves its pages. Its
 * routines and open tasks go to the Bot `remove` names, or its lead is asked to see to them.
 */
export function useDeleteBot(bot: Pick<Bot, "id" | "name">, gone: () => void) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const queryClient = useQueryClient();
  const restore = useRestoreTrash();
  const [deleting, setDeleting] = useState(false);
  const remove = async (successor?: string) => {
    setDeleting(true);
    try {
      const { trash } = await client.botAdmin.delete({
        botId: bot.id,
        ...(successor ? { successor } : {}),
      });
      tell({
        text: t("botEditor.deleted", { name: bot.name }),
        action: {
          label: t("trash.undo"),
          onPress: () => void restore(trash, "bot", bot.name),
        },
      });
      void queryClient.invalidateQueries();
      gone();
    } catch {
      tell({ tone: "error", text: t("botEditor.deleteFailed", { name: bot.name }) });
      setDeleting(false);
    }
  };
  return { deleting, remove };
}
