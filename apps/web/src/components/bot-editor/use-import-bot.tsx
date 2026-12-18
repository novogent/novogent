import { botIdFor, botNameFromFile } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { client, orpc } from "@/utils/orpc";

/**
 * Bringing in a Bot file exported from Novogent or Hermes. The Bot gets the file's name as its id
 * (or the next free one), arrives with the name and colour it was exported with, and its chat opens.
 */
export function useImportBot() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const take = async (file: File) => {
    setBusy(true);
    const pending = toast.loading(t("botEditor.importing", { file: file.name }));
    try {
      // The ids taken now, waiting for the list when it is still loading: an id picked from no list
      // is the file's own, which Hermes refuses while that Bot is here.
      const bots = await queryClient.ensureQueryData(orpc.bots.list.queryOptions());
      const taken = bots.map((bot) => bot.id);
      const saved = await client.botAdmin.import({
        id: botIdFor(botNameFromFile(file.name), taken),
        file,
      });
      toast.success(t("botEditor.imported", { name: saved.bot.name }), { id: pending });
      await queryClient.invalidateQueries();
      void navigate({ to: "/bots/$botId", params: { botId: saved.bot.id } });
    } catch {
      toast.error(t("botEditor.importFailed"), { id: pending });
    } finally {
      setBusy(false);
    }
  };

  return {
    busy,
    /** Opens the file picker; call it from a tap. */
    pick: () => input.current?.click(),
    /** Render once on the screen. */
    input: (
      <input
        ref={input}
        type="file"
        accept=".gz,.tgz,application/gzip,application/x-gzip"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void take(file);
        }}
      />
    ),
  };
}
