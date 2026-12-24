import { useLocalStart } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";

import { LocalModelRow, Progress } from "@/components/settings/local-model-row";
import { ListSkeleton, LoadError } from "@/components/states";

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

  if (overview.isPending) return <ListSkeleton label={t("common.loading")} rows={2} />;
  if (overview.isError || !data) {
    return (
      <LoadError
        message={t("localModels.loadError")}
        retry={t("common.retry")}
        onRetry={() => void overview.refetch()}
      />
    );
  }
  if (!data.supported) {
    return (
      <p className="text-subhead text-pretty text-ink-2">
        {t("onboarding.connect.localUnsupported")}
      </p>
    );
  }
  if (offered.length === 0) {
    return (
      <p className="text-subhead text-pretty text-ink-2">{t("onboarding.connect.localEmpty")}</p>
    );
  }

  return (
    <div className="space-y-3">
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
      <ul className="card overflow-hidden">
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
      </ul>
      {starting ? (
        <p role="status" className="px-1 text-footnote text-ink-2">
          {t("onboarding.connect.localStarting")}
        </p>
      ) : null}
      {refusal ? (
        <p role="alert" className="px-1 text-footnote text-danger">
          {t(refusal)}
        </p>
      ) : null}
    </div>
  );
}
