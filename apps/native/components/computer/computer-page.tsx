import type { AvailableComputer, ComputerAsk } from "@novogent/api/schemas/computer";
import { computerStateKey, computerView, dateFormat, isYours } from "@novogent/core";
import { useBrowserOnScreen, useComputerDetails, useComputerStill } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Card, ListGroup, Row } from "@novogent/ui-native/components/list";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { Check, Info, TriangleAlert } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { useBotRights } from "@/components/bot-page/rights";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";

import { CommandPlaces } from "./command-places";
import { Fold } from "./fold";
import { LiveViewer } from "./live-viewer";
import { ComputerPreview } from "./preview";
import { ComputerSetup, SetupPasswordSheet } from "./setup";
import { useComputer } from "./use-computer";

/**
 * A Bot's computer (`/bots/[botId]/computer`): its screen and who has it, the one thing to do now
 * (turn it on, take over, give it back), setting it up on the server, whether the Bot's browser
 * opens there, where the Bot runs its commands, and the technical details folded away.
 */
export function ComputerPage({ botId, watch = false }: { botId: string; watch?: boolean }) {
  const { t } = useTranslation();
  const { name, hue } = useBotOf(botId);
  const [viewing, setViewing] = useState(watch);
  const computer = useComputer(botId, name);
  const { status } = computer;
  const rights = useBotRights(botId);
  const places = rights.may("manage") ? <CommandPlaces botId={botId} name={name} /> : null;

  const body = () => {
    if (status.isPending) return <ListSkeleton rows={2} />;
    // A poll that fails keeps the last status on screen, so an open live view stays open.
    if (!status.data)
      return (
        <>
          <LoadError
            message={t("computer.loadError", { name })}
            onRetry={() => void status.refetch()}
          />
          {places}
        </>
      );
    const data = status.data;
    const view = computerView(data);
    // Where commands run does not depend on the computer, so it shows whatever the screen's state.
    if (view.kind === "unavailable" || view.kind === "unsupported")
      return (
        <>
          <Notice icon={Info}>{t(`computer.${view.kind}`)}</Notice>
          {places}
        </>
      );
    if (data.availability !== "available") return places;
    if (view.kind === "needs-setup" || view.kind === "setting-up" || view.kind === "setup-failed")
      return (
        <>
          <ComputerSetup
            view={view}
            name={name}
            starting={computer.setUp.isPending}
            onStart={() => computer.setUp.mutate()}
            onCheck={() => void status.refetch()}
          />
          <SetupPasswordSheet
            open={view.kind === "setting-up" && view.asking && data.canSetUp}
            sending={computer.answer.isPending}
            onAnswer={(password) => computer.answer.mutate(password)}
          />
          {places}
          <Details status={data} />
        </>
      );
    return (
      <>
        <Hero
          botId={botId}
          name={name}
          status={data}
          computer={computer}
          onWatch={() => setViewing(true)}
        />
        {view.kind === "off" && view.justSetUp ? (
          <View className="flex-row items-center gap-2 px-1">
            <Icon icon={Check} size={16} tone="success" />
            <Text size="footnote" tone="ink-2" className="shrink">
              {t("computer.setup.done", { name })}
            </Text>
          </View>
        ) : null}
        {rights.may("manage") ? (
          <BrowserSetting botId={botId} name={name} canChange={rights.may("owner")} />
        ) : null}
        {places}
        <Details status={data} />
        {viewing && data.running ? (
          <ViewerFor
            botId={botId}
            name={name}
            hue={hue}
            status={data}
            computer={computer}
            onClose={() => setViewing(false)}
          />
        ) : null}
      </>
    );
  };

  return (
    <BotSubpage botId={botId} title={t("computer.title")} intro={t("computer.intro", { name })}>
      {body()}
    </BotSubpage>
  );
}

type Computer = ReturnType<typeof useComputer>;

function Hero({
  botId,
  name,
  status,
  computer,
  onWatch,
}: {
  botId: string;
  name: string;
  status: AvailableComputer;
  computer: Computer;
  onWatch: () => void;
}) {
  const { t, i18n } = useTranslation();
  const words = t(computerStateKey(status), { name });
  const since =
    status.running && status.control !== "bot" && status.since
      ? t("computer.since", {
          time: dateFormat(i18n.language, { timeStyle: "short" }).format(status.since),
        })
      : null;
  return (
    <View testID="computer" className="gap-4">
      {status.ask ? <AskBanner name={name} ask={status.ask} /> : null}
      <ComputerPreview
        botId={botId}
        name={name}
        status={status}
        tag={status.running && status.control === "bot" ? t("computer.live.live") : words}
        {...(status.running ? { onOpen: onWatch } : {})}
      />
      <View className="gap-1 px-1">
        <Text testID="computer-state" size="title" accessibilityRole="header">
          {words}
        </Text>
        {since ? (
          <Text size="footnote" tone="ink-2">
            {since}
          </Text>
        ) : null}
        {status.running && isYours(status.control) ? (
          <Text size="footnote" tone="ink-2">
            {t("computer.live.waits", { name })}
          </Text>
        ) : null}
        {status.running ? null : (
          <Text size="subhead" tone="ink-2">
            {t("computer.off.body", { name })}
          </Text>
        )}
      </View>
      <Actions name={name} status={status} computer={computer} onWatch={onWatch} />
    </View>
  );
}

function Actions({
  name,
  status,
  computer,
  onWatch,
}: {
  name: string;
  status: AvailableComputer;
  computer: Computer;
  onWatch: () => void;
}) {
  const { t } = useTranslation();
  const { busy, start, stop, takeOver, giveBack } = computer;
  const take = () =>
    takeOver.mutate(undefined, {
      onSuccess: (next) => next.availability === "available" && onWatch(),
    });
  if (!status.running)
    return (
      <View className="gap-2">
        {status.blocker ? (
          <Notice tone="warning" icon={TriangleAlert}>
            {t("computer.off.blocked")}
          </Notice>
        ) : null}
        <Button
          testID="computer-start"
          variant="primary"
          size="lg"
          disabled={busy || status.blocker !== null}
          busy={start.isPending}
          onPress={() => start.mutate()}
        >
          {start.isPending ? t("computer.off.turningOn") : t("computer.off.turnOn")}
        </Button>
      </View>
    );
  const { control } = status;
  return (
    <View className="gap-2">
      {isYours(control) ? (
        <>
          <Button
            testID="computer-give-back"
            variant="primary"
            size="lg"
            disabled={busy}
            onPress={() => giveBack.mutate(false)}
          >
            {t("computer.actions.giveBackTo", { name })}
          </Button>
          <Button
            testID={control === "you" ? "computer-watch" : "computer-take-over"}
            size="lg"
            disabled={busy}
            onPress={control === "you" ? onWatch : take}
          >
            {control === "you"
              ? t("computer.actions.backToScreen")
              : t("computer.actions.takeOverHere")}
          </Button>
        </>
      ) : (
        <>
          <Button
            testID="computer-take-over"
            variant="primary"
            size="lg"
            disabled={busy}
            busy={takeOver.isPending}
            onPress={take}
          >
            {control === "someone"
              ? t("computer.actions.takeOverHere")
              : t("computer.actions.takeOver")}
          </Button>
          <Button testID="computer-watch" size="lg" disabled={busy} onPress={onWatch}>
            {t("computer.actions.watch")}
          </Button>
        </>
      )}
      {control === "someone" ? (
        <Notice
          icon={Info}
          action={
            <Button
              testID="computer-force-back"
              size="sm"
              disabled={busy}
              onPress={() => giveBack.mutate(true)}
            >
              {t("computer.actions.forceBack", { name })}
            </Button>
          }
        >
          {t("computer.actions.forceNote")}
        </Notice>
      ) : null}
      {control === "someone" ? (
        <Text size="footnote" tone="ink-2" className="pt-2 text-center">
          {t("computer.actions.turnOffNote")}
        </Text>
      ) : null}
      <Button
        testID="computer-stop"
        variant="quietDanger"
        disabled={busy}
        onPress={() => stop.mutate(control !== "bot")}
      >
        {control === "someone"
          ? t("computer.actions.turnOffAnyway")
          : t("computer.actions.turnOff")}
      </Button>
    </View>
  );
}

/** The step the Bot asked a person to take its computer over for, in the Bot's words. */
function AskBanner({ name, ask }: { name: string; ask: ComputerAsk }) {
  const { t } = useTranslation();
  return (
    <View testID="computer-ask" className="rounded-2xl bg-accent-soft px-4 py-3">
      <Text size="footnote" tone="ink-2">
        {t("computer.ask.banner", { name })}
      </Text>
      <Text size="subhead" strong>
        {ask.step}
      </Text>
      {ask.detail ? (
        <Text size="footnote" tone="ink-2" selectable className="mt-1">
          {ask.detail}
        </Text>
      ) : null}
    </View>
  );
}

function ViewerFor({
  botId,
  name,
  hue,
  status,
  computer,
  onClose,
}: {
  botId: string;
  name: string;
  hue: number;
  status: AvailableComputer;
  computer: Computer;
  onClose: () => void;
}) {
  const still = useComputerStill(botId, status.control === "bot");
  return (
    <LiveViewer
      botId={botId}
      name={name}
      hue={hue}
      status={status}
      still={still}
      busy={computer.busy}
      onTakeOver={() => computer.takeOver.mutate()}
      onGiveBack={() => computer.giveBack.mutate(false, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
}

/** Whether the Bot's browser opens on this computer; the switch flips at once and puts itself back on a refusal. */
function BrowserSetting({
  botId,
  name,
  canChange,
}: {
  botId: string;
  name: string;
  canChange: boolean;
}) {
  const { t } = useTranslation();
  const { settings, change } = useBrowserOnScreen(botId);
  if (!settings) return null;
  const title = t("computer.settings.browserOnScreen", { name });
  return (
    <ListGroup
      title={t("computer.settings.title")}
      footer={canChange ? undefined : t("botPage.notGiven.change")}
    >
      <Row
        title={title}
        subtitle={t("computer.settings.browserHint", { name })}
        trailing={
          <Switch
            testID="browser-on-screen"
            checked={settings.browserOnScreen}
            label={title}
            disabled={!canChange}
            busy={change.isPending}
            onCheckedChange={(on) => change.mutate({ botId, on })}
          />
        }
      />
    </ListGroup>
  );
}

/** The technical side, folded: screen size, where it runs, free memory, what is missing. */
function Details({ status }: { status: AvailableComputer }) {
  const { t } = useTranslation();
  const rows = useComputerDetails(status);
  return (
    <Card className="px-4 py-1">
      <Fold testID="computer-details" title={t("computer.details.title")}>
        {rows.map(([term, value]) => (
          <View key={term} accessible className="flex-row gap-3 py-2">
            <Text size="footnote" tone="ink-2" className="w-32">
              {term}
            </Text>
            <Text size="footnote" className="flex-1">
              {value}
            </Text>
          </View>
        ))}
      </Fold>
    </Card>
  );
}
