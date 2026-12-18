import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { orpc } from "@/utils/orpc";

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
  const status = useQuery({
    ...orpc.computer.status.queryOptions({ input: { botId, viewer: PAGE_VIEWER } }),
    meta: { ownErrorState: true },
    refetchInterval: 5000,
  });
  const data = status.data;
  if (data?.availability !== "available" || !data.running) return null;
  const tag =
    data.control === "bot"
      ? t("computer.live.live")
      : data.control === "someone"
        ? t("computer.state.someone")
        : t("computer.state.you");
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
