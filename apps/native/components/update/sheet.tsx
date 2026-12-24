import { useNovogentUpdate } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { RunningUpdate, WaitingWords } from "@/components/settings/novogent-update";

/**
 * What installing the server's waiting update does, with "Update now" and "Later". While it runs the
 * sheet shows the server's own stage, also through the minute the server is away, and then how it
 * ended; closing it leaves the update running.
 */
export function UpdateSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={() => onOpenChange(false)} title={t("settings.updates.title")}>
      <View testID="update-sheet" className="gap-4 px-5 pb-2">
        <Content close={() => onOpenChange(false)} />
      </View>
    </Sheet>
  );
}

function Content({ close }: { close: () => void }) {
  const { t } = useTranslation();
  const { state, actions, last } = useNovogentUpdate();
  const found = state.data;
  if (!found)
    return state.isPending && !state.isPaused ? (
      <ListSkeleton rows={2} />
    ) : (
      <LoadError message={t("settings.updates.loadFailed")} onRetry={() => void state.refetch()} />
    );
  const { running, waiting, way } = found;
  const installs = !running && waiting?.canInstall === true;
  return (
    <>
      {running ? <RunningUpdate running={running} /> : null}
      {last ? (
        <Text testID="update-last" size="subhead" accessibilityLiveRegion="polite">
          {last}
        </Text>
      ) : null}
      {!running && waiting ? <WaitingWords waiting={waiting} way={way} /> : null}
      {installs ? (
        <Text size="footnote" tone="ink-2">
          {t("settings.updates.installHint")}
        </Text>
      ) : null}
      <View className="gap-2">
        {installs ? (
          <Button
            testID="update-install"
            variant="primary"
            size="lg"
            busy={actions.install.isPending}
            onPress={() => actions.install.mutate({})}
          >
            {t("desktop.updates.install")}
          </Button>
        ) : null}
        <Button size="lg" variant={installs ? "quiet" : "secondary"} onPress={close}>
          {t(installs ? "desktop.updates.later" : "common.close")}
        </Button>
      </View>
    </>
  );
}
