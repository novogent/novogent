import { computerCardTagKey } from "@novogent/core";
import { useComputerStatus } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { useNavigate } from "@tanstack/react-router";

import { ComputerPreview } from "./preview";
import { PAGE_VIEWER } from "./screen-stream";

/**
 * A Bot's computer inside its chat, under the steps that used it: the screen live while it is on,
 * opening the live view on a press. Nothing while the computer is off or this Hermes has none, so a
 * chat shows it only where it helps.
 */
export function ComputerCard({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data } = useComputerStatus(botId, PAGE_VIEWER, 5000);
  if (data?.availability !== "available" || !data.running) return null;
  const tag = t(computerCardTagKey(data));
  return (
    <section aria-label={t("computer.card.title", { name })} className="max-w-140">
      <ComputerPreview
        botId={botId}
        name={name}
        status={data}
        tag={tag}
        onOpen={() =>
          void navigate({ to: "/bots/$botId/computer", params: { botId }, search: { watch: true } })
        }
      />
    </section>
  );
}
