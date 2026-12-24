import { useLocalStart } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup } from "@novogent/ui-native/components/list";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { LocalModelRow, Progress } from "@/components/settings/local-model-row";

/**
 * A model on the server itself, set up in one tap. Settings' "Models on this computer" has the whole
 * catalog.
 */
export function LocalPanel({
  mainName,
  onConnected,
}: {
  mainName: string;
  onConnected: (name: string) => void;
}) {
  const { t } = useTranslation();
  const { overview, offered, installing, busy, waiting, starting, refusal, actions } =
    useLocalStart(onConnected);
  const { data } = overview;

  if (overview.isPending) return <ListSkeleton rows={2} />;
  if (overview.isError || !data)
    return (
      <LoadError message={t("localModels.loadError")} onRetry={() => void overview.refetch()} />
    );
  if (!data.supported || offered.length === 0)
    return (
      <Text size="subhead" tone="ink-2">
        {t(
          data.supported ? "onboarding.connect.localEmpty" : "onboarding.connect.localUnsupported",
        )}
      </Text>
    );

  return (
    <View className="gap-3">
      {installing ? (
        <Progress
          job={installing}
          name={t("localModels.engine")}
          canChange={data.canChange}
          busy={busy}
          onPause={() => actions.pause(installing)}
          onResume={() => actions.resume(installing)}
        />
      ) : null}
      <ListGroup>
        {offered.map((model) => (
          <LocalModelRow
            key={model.id}
            model={model}
            overview={data}
            mainName={mainName}
            busy={waiting(model)}
            actions={actions}
          />
        ))}
      </ListGroup>
      {starting ? (
        <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite">
          {t("onboarding.connect.localStarting")}
        </Text>
      ) : null}
      {refusal ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert">
          {t(refusal)}
        </Text>
      ) : null}
    </View>
  );
}
