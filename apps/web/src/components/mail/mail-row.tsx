import { useBotMail } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Mail } from "lucide-react";

import { useBotRights } from "@/components/bot-page/rights";
import { LinkRow, Tile } from "@/components/settings/list";

/** The row on a Bot's page that opens its mail address; without one only an owner has the row. */
export function MailRow({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const { may } = useBotRights(botId);
  const { query } = useBotMail(botId);
  const address = query.data?.address;
  if (!address && !may("owner")) return null;
  return (
    <LinkRow
      id="bot-mail"
      to="/bots/$botId/mail"
      params={{ botId }}
      icon={
        <Tile>
          <Mail />
        </Tile>
      }
      title={t("mail.open", { name })}
      detail={address ?? (query.data ? t("mail.none") : undefined)}
    />
  );
}
