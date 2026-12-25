import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";

import { MyMail } from "@/components/mail/my-mail";
import { SettingsPage } from "@/components/settings/settings-page";

interface MailSearch {
  /** The key of a link that a mail brought. */
  confirm?: string;
}

export const Route = createFileRoute("/_auth/settings/mail")({
  validateSearch: (search: Record<string, unknown>): MailSearch => ({
    // A key of digits alone is read as a number.
    confirm: search.confirm === undefined ? undefined : String(search.confirm),
  }),
  component: MailScreen,
});

/** The addresses from which the signed-in person's mail starts work. */
function MailScreen() {
  const { t } = useTranslation();
  const { confirm } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <SettingsPage title={t("mail.my.title")} intro={t("mail.my.intro")}>
      <MyMail link={confirm} onLinkUsed={() => void navigate({ search: {}, replace: true })} />
    </SettingsPage>
  );
}
