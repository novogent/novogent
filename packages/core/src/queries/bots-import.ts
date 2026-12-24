import type { AppRouterClient } from "@novogent/api/routers/index";
import { useTranslation } from "@novogent/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { type Arrival, botNameFromFile, profileNameFor } from "../index.ts";
import { type HomeChoiceState, usePlacement } from "./bots-home.ts";

/** How bringing a file in goes, for a line that stays until the next one; null takes it away. */
export type ImportProgress = { state: "working" | "done" | "failed"; text: string } | null;

/**
 * Bringing in a Bot file exported from Novogent or Hermes, once the owner read it. The Bot gets the
 * file's name as its profile name (or the next free one), arrives with the name and colour it was
 * exported with, and `open` opens its chat.
 */
export function useBotFile<F extends File>({
  client,
  choice: { home, available, takenProfiles },
  say,
  open,
}: {
  /** The workspace's client as it sends this app's files. */
  client: AppRouterClient;
  choice: HomeChoiceState;
  say: (progress: ImportProgress) => void;
  open: (botId: string) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const placement = usePlacement<{ profileName: string }>();
  const [busy, setBusy] = useState(false);
  const [read, setRead] = useState<{ file: F; arrival: Arrival } | null>(null);
  const failed = () => say({ state: "failed", text: t("botEditor.importFailed") });

  /** The file's text comes first: nothing of the Bot reaches Hermes until the owner accepts it. */
  const review = async (file: F): Promise<boolean> => {
    if (!available || busy) return false;
    setBusy(true);
    say({ state: "working", text: t("botEditor.arrival.reading", { name: file.name }) });
    try {
      setRead({ file, arrival: await client.botAdmin.reviewFile({ file }) });
      say(null);
      return true;
    } catch {
      failed();
      return false;
    } finally {
      setBusy(false);
    }
  };

  const take = async (reviewed: string) => {
    if (!read) return;
    const { file } = read;
    setRead(null);
    setBusy(true);
    say({ state: "working", text: t("botEditor.importing", { file: file.name }) });
    try {
      const saved = await client.botAdmin.import({
        home,
        ...placement.take(JSON.stringify([home, file.name, file.size, file.lastModified]), {
          profileName: profileNameFor(botNameFromFile(file.name), takenProfiles),
        }),
        file,
        reviewed,
      });
      placement.clear();
      say({ state: "done", text: t("botEditor.imported", { name: saved.bot.name }) });
      await queryClient.invalidateQueries();
      open(saved.bot.id);
    } catch (error) {
      placement.failed(error);
      failed();
    } finally {
      setBusy(false);
    }
  };

  return { busy, read, review, take, close: () => setRead(null) };
}
