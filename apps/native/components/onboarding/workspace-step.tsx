import type { WorkspaceStep as MakingStep } from "@novogent/api/schemas/workspaces";
import { stepRows, useNewWorkspace } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { DEFAULT_BOT_HUE } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Card } from "@novogent/ui-native/components/list";
import { Notice } from "@novogent/ui-native/components/states";
import { openBrowserAsync } from "expo-web-browser";
import { TriangleAlert } from "lucide-react-native";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { StepList } from "@/components/step-list";

import { Moment } from "./moment";
import { Bloom, StepFrame } from "./step";

/**
 * Names a new workspace on this server, shows what setting it up takes as the server reports each
 * step, then opens it in the phone's browser, where its owner's account is made. A failure keeps the
 * name for another try.
 */
export function WorkspaceStep({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const work = useNewWorkspace(async (url) => {
    await openBrowserAsync(url);
  });
  const { making } = work;
  const leave = (
    <Button testID="back" variant="quiet" size="lg" onPress={onBack}>
      {t("common.back")}
    </Button>
  );

  if (making) {
    const label = (step: MakingStep) => t(`settings.workspaces.steps.${step}`);
    return (
      <StepFrame
        key="making"
        title={t(making.made ? "botEditor.making.ready" : "botEditor.making.title", {
          name: making.subject,
        })}
        body={t(making.made ? "settings.workspaces.hint" : "settings.workspaces.making")}
        footer={
          making.made ? (
            <>
              {work.openFailed ? (
                <Notice tone="danger" icon={TriangleAlert}>
                  {t("settings.workspaces.openFailed")}
                </Notice>
              ) : null}
              <Button
                testID="open"
                variant="primary"
                size="lg"
                busy={work.opening}
                onPress={work.openAgain}
              >
                {t("settings.workspaces.open")}
              </Button>
              {leave}
            </>
          ) : null
        }
      >
        <View className="items-center gap-8">
          <View className="size-32 items-center justify-center">
            {making.made ? <Bloom /> : null}
            <BotFace
              botId="default"
              hue={DEFAULT_BOT_HUE}
              size={96}
              state={making.made ? "done" : "working"}
            />
          </View>
          {making.steps.length > 0 ? (
            <Moment delay={100} className="w-full">
              <Card>
                <View className="px-4" accessibilityLiveRegion="polite">
                  <StepList steps={stepRows(making, label)} />
                </View>
              </Card>
            </Moment>
          ) : null}
        </View>
      </StepFrame>
    );
  }

  return (
    <StepFrame
      key="name"
      title={t("settings.workspaces.create")}
      body={t("settings.workspaces.hint")}
      footer={
        <>
          <Button
            testID="create-workspace"
            variant="primary"
            size="lg"
            onPress={() => void work.create()}
          >
            {t("settings.workspaces.create")}
          </Button>
          {leave}
        </>
      }
    >
      <Moment delay={100} className="gap-3">
        <Field
          testID="workspace-name"
          label={t("settings.workspaces.name")}
          error={work.invalid ? t("settings.workspaces.invalid") : undefined}
          autoComplete="off"
          autoCapitalize="words"
          value={work.name}
          onChangeText={work.rename}
          onSubmitEditing={() => void work.create()}
          returnKeyType="done"
        />
        {work.failed ? (
          <Notice tone="danger" icon={TriangleAlert}>
            {t("settings.workspaces.createFailed")}
          </Notice>
        ) : null}
      </Moment>
    </StepFrame>
  );
}
