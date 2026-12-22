import { profileNameFor, botNameFromFile } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { type useHomeChoice, usePlacement } from "@/components/roster/home-choice";
import { client } from "@/utils/orpc";

import { ArrivalSheet, type Arrival } from "./arrival-review";

/**
 * Bringing in a Bot file exported from Novogent or Hermes, once the owner read it. The Bot gets the
 * file's name as its profile name (or the next free one), arrives with the name and colour it was
 * exported with, and its chat opens.
 */
export function useImportBot({ home, available, takenProfiles }: ReturnType<typeof useHomeChoice>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const placement = usePlacement<{ profileName: string }>();
  const [busy, setBusy] = useState(false);
  const [read, setRead] = useState<{ file: File; arrival: Arrival } | null>(null);

  /** The file's text comes first: nothing of the Bot reaches Hermes until the owner accepts it. */
  const review = async (file: File) => {
    setBusy(true);
    const pending = toast.loading(t("botEditor.arrival.reading", { name: file.name }));
    try {
      setRead({ file, arrival: await client.botAdmin.reviewFile({ file }) });
      toast.dismiss(pending);
    } catch {
      toast.error(t("botEditor.importFailed"), { id: pending });
    } finally {
      setBusy(false);
    }
  };

  const take = async (file: File, reviewed: string) => {
    setRead(null);
    setBusy(true);
    const pending = toast.loading(t("botEditor.importing", { file: file.name }));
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
      toast.success(t("botEditor.imported", { name: saved.bot.name }), { id: pending });
      await queryClient.invalidateQueries();
      void navigate({ to: "/bots/$botId", params: { botId: saved.bot.id } });
    } catch (error) {
      placement.failed(error);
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
      <>
        <input
          key={home}
          ref={input}
          disabled={!available || busy}
          type="file"
          accept=".gz,.tgz,application/gzip,application/x-gzip"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file && available && !busy) void review(file);
          }}
        />
        <ArrivalSheet
          name={read?.file.name ?? ""}
          arrival={read?.arrival ?? null}
          onClose={() => setRead(null)}
          onAccept={(digest) => read && void take(read.file, digest)}
        />
      </>
    ),
  };
}
