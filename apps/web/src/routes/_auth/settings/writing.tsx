import { useWritingPage } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";

import { SettingsPage } from "@/components/settings/settings-page";
import { SentMailLearning } from "@/components/settings/sent-mail-learning";
import { OwnWords } from "@/components/settings/writing-style";
import { ListSkeleton, LoadError } from "@/components/states";

export const Route = createFileRoute("/_auth/settings/writing")({
  component: WritingScreen,
});

/**
 * How the signed-in person writes, for the Bots that draft for them: their own words, and what was
 * learned from mail they sent, which they start, check and delete here.
 */
function WritingScreen() {
  const { t } = useTranslation();
  const page = useWritingPage();
  return (
    <SettingsPage title={t("readyJobs.style.title")} intro={t("readyJobs.style.intro")}>
      {page.pending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : page.failed ? (
        <LoadError message={t("readyJobs.style.loadError")} onRetry={page.retry} />
      ) : (
        <>
          {/* Keyed, so the field starts from words saved elsewhere. */}
          <OwnWords key={page.lines} page={page} />
          <SentMailLearning page={page} />
        </>
      )}
    </SettingsPage>
  );
}
