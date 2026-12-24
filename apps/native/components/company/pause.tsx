import { usePause, usePauseNotice } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Notice } from "@novogent/ui-native/components/states";
import { CirclePause } from "lucide-react-native";

/** That the company is paused, by whom and since when, with the way back for whoever may use it. */
export function PausedNotice() {
  const { t } = useTranslation();
  const notice = usePauseNotice();
  if (!notice) return null;
  const { title, line, unconfirmed, independent, resume, busy } = notice;
  return (
    <Notice
      tone="warning"
      icon={CirclePause}
      action={
        resume ? (
          <Button testID="resume-all" size="sm" variant="primary" busy={busy} onPress={resume}>
            {t("company.pause.resume")}
          </Button>
        ) : undefined
      }
    >
      {[title, line, unconfirmed, independent].filter(Boolean).join("\n")}
    </Notice>
  );
}

/**
 * The Budget page's Pause all: a button with its words on an iPad, a disc on a phone. It shows an
 * owner while the company runs; a paused company shows the notice instead.
 */
export function PauseAllButton({ wide }: { wide: boolean }) {
  const { t } = useTranslation();
  const { paused, pause, busy, owner } = usePause();
  if (paused || !owner) return null;
  if (!wide)
    return (
      <IconButton
        testID="pause-all"
        icon={CirclePause}
        label={t("company.pause.pauseAll")}
        disabled={busy}
        onPress={pause}
      />
    );
  return (
    <Button testID="pause-all" icon={CirclePause} disabled={busy} onPress={pause}>
      {t("company.pause.pauseAll")}
    </Button>
  );
}
