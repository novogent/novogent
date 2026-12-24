import { useApi, useMemoryHost, useMemoryHostSetup } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Loaded } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { ArrowUpRight } from "lucide-react-native";
import { View } from "react-native";

import { openLink } from "@/lib/browser";
import { useSession } from "@/lib/session";

import { useKeptNote } from "./turning-on";

const DOCKER_INSTALL = "https://docs.docker.com/get-started/get-docker/";

/**
 * Memory run by Novogent itself (ADR-026): one press sets Honcho up in Docker on the server's
 * machine and turns memory on with it, once memory's models are picked. A setup goes on when the
 * page closes, and the page follows it again when it opens.
 */
export function MemoryHost() {
  const { t } = useTranslation();
  const host = useMemoryHost();
  return (
    <View testID="memory-host" className="gap-2">
      <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
        {t("memory.host.title")}
      </Text>
      <Loaded query={host} failed={t("memory.host.loadFailed")} rows={1}>
        {(data) =>
          data.blocked === "notInstalled" || data.blocked === "unsupported" ? (
            <Text size="subhead" tone="ink-2" className="px-1">
              {t(`memory.host.blocked.${data.blocked}`)}
            </Text>
          ) : data.blocked ? (
            <Blocked
              blocked={data.blocked}
              checking={host.isFetching}
              onCheck={() => void host.refetch()}
            />
          ) : (
            <SetUp running={data.setup.state === "running"} />
          )
        }
      </Loaded>
    </View>
  );
}

function Blocked({
  blocked,
  checking,
  onCheck,
}: {
  blocked: "noDocker" | "dockerStopped" | "dockerDenied";
  checking: boolean;
  onCheck: () => void;
}) {
  const { t } = useTranslation();
  const { workspace } = useSession();
  return (
    <View className="gap-3 px-1">
      <Text size="subhead" tone="ink-2">
        {t(`memory.host.blocked.${blocked}`)}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {blocked === "noDocker" ? (
          <Button
            icon={ArrowUpRight}
            accessibilityRole="link"
            onPress={() => void openLink(DOCKER_INSTALL, workspace.origin)}
          >
            {t("memory.host.installDocker")}
          </Button>
        ) : null}
        <Button testID="memory-host-check" busy={checking} onPress={onCheck}>
          {t("memory.host.check")}
        </Button>
      </View>
    </View>
  );
}

function SetUp({ running }: { running: boolean }) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const keptNote = useKeptNote();
  const { step, problem, ready, needsModels, start } = useMemoryHostSetup(running, (failed) => {
    tell({
      tone: "success",
      text: `${t("memory.setup.turnedOn")} ${t("memory.setup.turnedOnBody")}`,
    });
    keptNote(failed);
  });
  return (
    <View className="gap-3 px-1">
      <Text size="subhead" tone="ink-2">
        {t("memory.host.body")}
      </Text>
      {step ? (
        <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite">
          {t(`memory.host.steps.${step}`)}
        </Text>
      ) : null}
      {problem ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert">
          {t(`memory.host.problems.${problem}`)}
        </Text>
      ) : null}
      <Button
        testID="memory-set-up"
        variant="primary"
        size="lg"
        disabled={!ready}
        busy={step !== null}
        onPress={start}
      >
        {problem ? t("memory.host.again") : t("memory.host.action")}
      </Button>
      {needsModels ? (
        <Text size="footnote" tone="ink-2">
          {t("memory.host.needsModels")}
        </Text>
      ) : null}
    </View>
  );
}
