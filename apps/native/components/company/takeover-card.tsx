import type { DecisionView } from "@novogent/api/schemas/company";
import type { TakeoverState } from "@novogent/core";
import { useTakeover } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { Monitor } from "lucide-react-native";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { PAGE_VIEWER } from "@/components/computer/screen-stream";
import { AskFrame, useAsker } from "@/components/for-you/ask-card";
import { go } from "@/lib/go";

import { DecisionChat } from "./decisions";
import { useBotNames } from "./rule-change";
import { useRuleError } from "./rule-sheet";

/**
 * A Bot's request for a person to take its computer over for one step, where it asked (its chat),
 * For you and the Hub, drawn as a permission card: the Bot's face and name, the step in its words
 * and the one thing to do now. Taking over opens the computer in this app's control; giving it
 * back there (or here) tells the Bot to carry on, and Not now tells it to go on without the step.
 */
export function TakeoverCard({
  decisionId,
  title,
  initial,
}: {
  decisionId: string;
  title: string | null;
  initial?: DecisionView;
}) {
  const { t } = useTranslation();
  const takeover = useTakeover({
    decisionId,
    initial,
    viewer: PAGE_VIEWER,
    botName: useBotNames(),
    ruleError: useRuleError(),
    open: (botId) => go(`/bots/${botId}/computer?watch=true`),
  });
  const { view, waiting, state, name, line } = takeover;
  const step = view?.title ?? title ?? "";
  const asker = useAsker(view?.bot ?? null, view?.createdAt ?? null);
  return (
    <View testID={`takeover-${state.kind}`}>
      <AskFrame
        label={view ? t("computer.ask.title", { name }) : step}
        face={
          view?.bot ? (
            <BotFace
              botId={asker.id}
              hue={asker.hue}
              size={40}
              state={waiting ? "waiting" : "done"}
            />
          ) : (
            <View className="size-10 items-center justify-center rounded-full bg-fill-2">
              <Icon icon={Monitor} />
            </View>
          )
        }
        name={view?.bot ? name : t("computer.title")}
        meta={view ? asker.meta : t("common.loading")}
        kind="permission"
        text={step}
        detail={view?.detail}
        status={
          <>
            {line ? (
              <Text size="subhead" tone="ink-2" accessibilityLiveRegion="polite" className="mt-1.5">
                {line}
              </Text>
            ) : null}
            {view?.bot && initial ? (
              <View className="-ms-3 mt-1 items-start">
                <DecisionChat bot={view.bot} topic={view.topic} />
              </View>
            ) : null}
          </>
        }
        actions={
          waiting && state.kind !== "loading" ? (
            <Actions
              state={state}
              name={name}
              busy={takeover.busy}
              onTake={takeover.take}
              onOpen={takeover.open}
              onGiveBack={takeover.giveBack}
              onDecline={takeover.decline}
            />
          ) : null
        }
      />
    </View>
  );
}

function Actions({
  state,
  name,
  busy,
  onTake,
  onOpen,
  onGiveBack,
  onDecline,
}: {
  state: TakeoverState;
  name: string;
  busy: boolean;
  onTake: (start: boolean) => void;
  onOpen: () => void;
  onGiveBack: () => void;
  onDecline: () => void;
}) {
  const { t } = useTranslation();
  const notNow = (
    <Button testID="takeover-decline" disabled={busy} onPress={onDecline}>
      {t("computer.ask.notNow")}
    </Button>
  );
  switch (state.kind) {
    case "waiting":
      return (
        <>
          <Button
            testID="takeover-take"
            variant="primary"
            busy={busy}
            onPress={() => onTake(false)}
          >
            {t("computer.actions.takeOver")}
          </Button>
          {notNow}
        </>
      );
    case "off":
      return (
        <>
          <Button
            testID="takeover-turn-on"
            variant="primary"
            busy={busy}
            disabled={state.blocked}
            onPress={() => onTake(true)}
          >
            {busy ? t("computer.off.turningOn") : t("computer.ask.turnOn")}
          </Button>
          {notNow}
        </>
      );
    case "yours":
      return (
        <>
          <Button testID="takeover-open" variant="primary" onPress={onOpen}>
            {t("computer.ask.open")}
          </Button>
          <Button testID="takeover-give-back" disabled={busy} onPress={onGiveBack}>
            {t("computer.actions.giveBackTo", { name })}
          </Button>
        </>
      );
    case "someone":
      return (
        <Button testID="takeover-watch" onPress={onOpen}>
          {t("computer.actions.watch")}
        </Button>
      );
    case "unavailable":
      return notNow;
    default:
      return null;
  }
}
