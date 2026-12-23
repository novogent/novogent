import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { toast } from "sonner";

import { useBotRights } from "@/components/bot-page/rights";
import { Tile } from "@/components/settings/list";
import { client, orpc } from "@/utils/orpc";

/**
 * On a Bot's page, a Bot the server could not give Novogent's Hermes plugin by itself: it works
 * outside the company layer (no operating policy, no company tools) until it is brought in. Nothing
 * shows while the answer is unknown, or for a Bot whose plugin somebody turned off in Hermes.
 */
export function CompanyToolsNotice({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const owner = useBotRights(botId).may("owner");
  const tools = useQuery({
    ...orpc.company.botTools.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
    retry: false,
    // Each answer is a Hermes process listing the profile's plugins; it changes only on a join.
    staleTime: 5 * 60_000,
  });
  const join = useMutation({
    mutationFn: () => client.company.joinBot({ botId }),
    onSuccess: (result) => {
      queryClient.setQueryData(orpc.company.botTools.queryKey({ input: { botId } }), result);
      if (result.on) toast(t("company.botTools.turnedOn", { name }));
      else toast.error(t("company.botTools.failed", { name }));
    },
    onError: () => toast.error(t("company.botTools.failed", { name })),
  });

  if (!tools.data?.failed) return null;
  return (
    <section data-company-tools="off" className="flex items-center gap-3 card px-4 py-3">
      <Tile>
        <Building2 />
      </Tile>
      <div className="min-w-0 flex-1">
        <h2 className="text-body text-pretty">{t("company.botTools.off", { name })}</h2>
        <p className="text-footnote text-pretty text-ink-2">{t("company.botTools.offDetail")}</p>
      </div>
      {owner ? (
        <Button variant="primary" onClick={() => join.mutate()} busy={join.isPending}>
          {t("company.botTools.turnOn")}
        </Button>
      ) : null}
    </section>
  );
}
