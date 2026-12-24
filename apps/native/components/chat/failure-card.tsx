import { failureFix, type TurnFailure } from "@novogent/api/schemas/turn-failure";
import { dateFormat } from "@novogent/core";
import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Notice } from "@novogent/ui-native/components/states";
import { useMutation } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react-native";
import { View } from "react-native";

import { useBotRights } from "@/components/bot-page/rights";
import { go } from "@/lib/go";

/**
 * A reply that failed: what happened in plain words, the action that fits the cause Hermes named,
 * for whoever may do it, and Try again. A cause Novogent does not know shows Hermes's own line.
 */
export function FailureCard({
  botId,
  topic,
  name,
  error,
  failure,
  onRetry,
  onModel,
}: {
  botId: string;
  topic: string | null;
  name: string;
  /** Hermes's own words for the failure. */
  error: string | undefined;
  /** The cause Hermes named; absent when it named none. */
  failure: TurnFailure | undefined;
  onRetry?: () => void;
  /** Opens the model picker. */
  onModel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const { may } = useBotRights(botId);
  const summarize = useMutation(orpc.bots.summarize.mutationOptions());
  const fix = failureFix(failure);
  const service = failure?.service ?? t("chat.failure.service");
  const resetsAt = failure?.resetsAt;
  const why =
    fix === "limit" && resetsAt !== undefined && resetsAt > Date.now()
      ? t("chat.failure.why.limitUntil", {
          service,
          when: dateFormat(i18n.language, {
            weekday: "short",
            hour: "numeric",
            minute: "2-digit",
          }).format(new Date(resetsAt)),
        })
      : fix
        ? t(`chat.failure.why.${fix}`, { service })
        : null;
  const line = error?.split("\n")[0]?.slice(0, 160);
  const summarized = summarize.data?.summarized === true;
  const lines = [
    t("chat.failed", { name }),
    why,
    !fix && line ? t("chat.failedDetail", { message: line }) : null,
    summarize.isError || summarize.data?.summarized === false
      ? t("chat.info.summarizeFailed")
      : summarized
        ? t("chat.failure.summarized")
        : null,
  ].filter((each) => each !== null);
  const signsIn = (fix === "signIn" || fix === "changeKey") && may("owner");
  const switches = fix !== null && fix !== "summarize" && may("manage");
  const shortens = fix === "summarize" && may("message") && !summarized;
  return (
    <View testID={`failure-${fix ?? "unknown"}`}>
      <Notice
        tone="danger"
        icon={CircleAlert}
        action={
          signsIn || switches || shortens || onRetry ? (
            <View className="flex-row flex-wrap gap-2">
              {signsIn ? (
                <Button
                  testID="failure-fix"
                  variant="primary"
                  onPress={() => go("/settings/models")}
                >
                  {t(`chat.failure.${fix}`)}
                </Button>
              ) : null}
              {switches ? (
                <Button testID="failure-model" onPress={onModel}>
                  {t("chat.failure.model")}
                </Button>
              ) : null}
              {shortens ? (
                <Button
                  testID="failure-summarize"
                  busy={summarize.isPending}
                  onPress={() => summarize.mutate(topic ? { botId, topic } : { botId })}
                >
                  {t(summarize.isPending ? "chat.info.summarizing" : "chat.info.summarize")}
                </Button>
              ) : null}
              {onRetry ? (
                <Button testID="failure-retry" onPress={onRetry} disabled={summarize.isPending}>
                  {t("chat.tryAgain")}
                </Button>
              ) : null}
            </View>
          ) : null
        }
      >
        {lines.join("\n")}
      </Notice>
    </View>
  );
}
