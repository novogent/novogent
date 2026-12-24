import { useBotTools } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Building2 } from "lucide-react";

import { useBotRights } from "@/components/bot-page/rights";
import { Tile } from "@/components/settings/list";

/**
 * On a Bot's page, a Bot the server could not give Novogent's Hermes plugin by itself: it works
 * outside the company layer (no operating policy, no company tools) until it is brought in. Nothing
 * shows while the answer is unknown, or for a Bot whose plugin somebody turned off in Hermes.
 */
export function CompanyToolsNotice({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const owner = useBotRights(botId).may("owner");
  const { outside, join, busy } = useBotTools(botId, name);
  if (!outside) return null;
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
        <Button variant="primary" onClick={join} busy={busy}>
          {t("company.botTools.turnOn")}
        </Button>
      ) : null}
    </section>
  );
}
