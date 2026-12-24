import type { AvailableComputer, ComputerAsk } from "@novogent/api/schemas/computer";
import { computerView, dateFormat, isYours } from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Laptop } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useBotRights } from "@/components/bot-page/rights";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { changeCached } from "@novogent/core/queries";
import { orpc } from "@/utils/orpc";

import { CommandPlaces } from "./command-places";
import { LiveViewer } from "./live-viewer";
import { ComputerPreview } from "./preview";
import { ComputerSetup, SetupPasswordSheet } from "./setup";
import { useComputer, useComputerStill } from "./use-computer";

/**
 * A Bot's computer (`/bots/$botId/computer`): its screen and who has it, the one thing to do now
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
    if (!status.data) {
      return (
        <>
          <LoadError
            botId={botId}
            message={t("computer.loadError", { name })}
            onRetry={() => void status.refetch()}
          />
          {places}
        </>
      );
    }
    const data = status.data;
    const view = computerView(data);
    // Where commands run does not depend on the computer, so it shows whatever the screen's state.
    if (view.kind === "unavailable") {
      return (
        <>
          <Notice>{t("computer.unavailable")}</Notice>
          {places}
        </>
      );
    }
    if (data.availability !== "available") return places;
    if (view.kind === "unsupported") {
      return (
        <>
          <Notice>{t("computer.unsupported")}</Notice>
          {places}
        </>
      );
    }
    if (view.kind === "needs-setup" || view.kind === "setting-up" || view.kind === "setup-failed") {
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
    }
    return (
      <>
        <div>
          <Hero
            botId={botId}
            name={name}
            status={data}
            computer={computer}
            onWatch={() => setViewing(true)}
          />
          {view.kind === "off" && view.justSetUp ? (
            <p className="mt-4 flex items-center gap-2 text-footnote text-ink-2">
              <Check className="size-4 shrink-0 text-success" aria-hidden />
              {t("computer.setup.done", { name })}
            </p>
          ) : null}
        </div>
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
    <BotSubpage
      botId={botId}
      title={t("computer.title")}
      intro={<p>{t("computer.intro", { name })}</p>}
    >
      {body()}
      <PersonsComputer botId={botId} name={name} />
    </BotSubpage>
  );
}

/**
 * In the desktop app, the way to its own window about Bots on the person's computer. The page knows
 * nothing of what they allowed there and says only where it stands, or that this Bot may not.
 */
function PersonsComputer({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const open = window.novogentDesktop?.openComputer;
  const mayTalk = useBotRights(botId).may("message");
  const standing = useQuery(
    orpc.devices.alone.queryOptions({
      input: { botId },
      enabled: open !== undefined && mayTalk,
    }),
  );
  if (!open || !mayTalk) return null;
  return (
    <ListGroup
      title={t("computer.yours.title")}
      footer={t(
        standing.data?.alone === false ? "computer.yours.shared" : "computer.yours.footer",
        { name },
      )}
    >
      <ButtonRow
        id="your-computer"
        icon={
          <Tile>
            <Laptop strokeWidth={1.75} />
          </Tile>
        }
        title={t("computer.yours.open")}
        // The press event itself cannot pass into the shell.
        onClick={() => open()}
        chevron
      />
    </ListGroup>
  );
}

type Computer = ReturnType<typeof useComputer>;

function stateWords(
  t: ReturnType<typeof useTranslation>["t"],
  status: AvailableComputer,
  name: string,
) {
  if (!status.running) return t("computer.state.off");
  switch (status.control) {
    case "bot":
      return t("computer.state.bot", { name });
    case "you":
      return t("computer.state.you");
    case "you-elsewhere":
      return t("computer.state.youElsewhere");
    case "someone":
      return t("computer.state.someone");
  }
}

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
  const words = stateWords(t, status, name);
  const since =
    status.running && status.control !== "bot" && status.since
      ? t("computer.since", {
          time: dateFormat(i18n.language, { timeStyle: "short" }).format(status.since),
        })
      : null;
  const takeOver = () => {
    computer.takeOver.mutate(undefined, {
      onSuccess: (next) => next.availability === "available" && onWatch(),
    });
  };
  return (
    <section aria-labelledby="computer-state">
      {status.ask ? <AskBanner name={name} ask={status.ask} /> : null}
      <ComputerPreview
        botId={botId}
        name={name}
        status={status}
        tag={status.running && status.control === "bot" ? t("computer.live.live") : words}
        {...(status.running ? { onOpen: onWatch } : {})}
      />
      <h2 id="computer-state" className="mt-4 text-title">
        {words}
      </h2>
      {since ? <p className="text-footnote text-ink-2">{since}</p> : null}
      {status.running && isYours(status.control) ? (
        <p className="mt-1 text-footnote text-ink-2">{t("computer.live.waits", { name })}</p>
      ) : null}
      {!status.running ? (
        <p className="mt-1 text-subhead text-ink-2">{t("computer.off.body", { name })}</p>
      ) : null}

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {!status.running ? (
          <>
            {status.blocker ? (
              <div className="sm:col-span-2">
                <Notice tone="warning">{t("computer.off.blocked")}</Notice>
              </div>
            ) : null}
            <Button
              variant="primary"
              size="lg"
              data-computer-action="start"
              onClick={() => computer.start.mutate()}
              disabled={computer.busy || status.blocker !== null}
              busy={computer.start.isPending}
              className="sm:col-span-2"
            >
              {computer.start.isPending ? t("computer.off.turningOn") : t("computer.off.turnOn")}
            </Button>
          </>
        ) : status.control === "you" || status.control === "you-elsewhere" ? (
          <>
            <Button
              variant="primary"
              size="lg"
              data-computer-action="give-back"
              onClick={() => computer.giveBack.mutate(false)}
              disabled={computer.busy}
            >
              <span className="truncate">{t("computer.actions.giveBackTo", { name })}</span>
            </Button>
            <Button
              size="lg"
              data-computer-action={status.control === "you" ? "watch" : "take-over"}
              onClick={status.control === "you" ? onWatch : takeOver}
              disabled={computer.busy}
            >
              {status.control === "you"
                ? t("computer.actions.backToScreen")
                : t("computer.actions.takeOverHere")}
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="primary"
              size="lg"
              data-computer-action="take-over"
              onClick={takeOver}
              disabled={computer.busy}
              busy={computer.takeOver.isPending}
            >
              {status.control === "someone"
                ? t("computer.actions.takeOverHere")
                : t("computer.actions.takeOver")}
            </Button>
            <Button
              size="lg"
              data-computer-action="watch"
              onClick={onWatch}
              disabled={computer.busy}
            >
              {t("computer.actions.watch")}
            </Button>
          </>
        )}
      </div>

      {status.running && status.control === "someone" ? (
        <Notice className="mt-4">
          <p className="text-footnote text-ink-2">{t("computer.actions.forceNote")}</p>
          <Button
            data-computer-action="force-back"
            onClick={() => computer.giveBack.mutate(true)}
            disabled={computer.busy}
            className="mt-2 max-w-full"
          >
            <span className="truncate">{t("computer.actions.forceBack", { name })}</span>
          </Button>
        </Notice>
      ) : null}

      {status.running ? (
        <div className="mt-4 flex flex-col items-center gap-1">
          {status.control === "someone" ? (
            <p className="text-center text-footnote text-ink-2">
              {t("computer.actions.turnOffNote")}
            </p>
          ) : null}
          <Button
            variant="quietDanger"
            data-computer-action="stop"
            onClick={() => computer.stop.mutate(status.control !== "bot")}
            disabled={computer.busy}
          >
            {status.control === "someone"
              ? t("computer.actions.turnOffAnyway")
              : t("computer.actions.turnOff")}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

/** The step the Bot asked a person to take its computer over for, in the Bot's words. */
function AskBanner({ name, ask }: { name: string; ask: ComputerAsk }) {
  const { t } = useTranslation();
  return (
    <div id="computer-ask" className="mb-4 rounded-xl bg-accent-soft px-4 py-3">
      <p className="text-footnote text-ink-2">{t("computer.ask.banner", { name })}</p>
      <p className="text-subhead font-medium text-pretty break-words">{ask.step}</p>
      {ask.detail ? (
        <p className="mt-1 text-footnote text-pretty break-words whitespace-pre-line text-ink-2 select-text">
          {ask.detail}
        </p>
      ) : null}
    </div>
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
      still={still.data?.picture ?? null}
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
  const queryClient = useQueryClient();
  const options = orpc.computer.settings.queryOptions({ input: { botId } });
  const settings = useQuery({ ...options, meta: { ownErrorState: true } });
  const change = useMutation(
    orpc.computer.setBrowserOnScreen.mutationOptions({
      onMutate: async ({ on }) => ({
        before: await changeCached(queryClient, options.queryKey, () => ({ browserOnScreen: on })),
      }),
      onError: (_error, _input, context) => {
        if (context?.before) queryClient.setQueryData(options.queryKey, context.before);
        toast.error(t("computer.toast.changeFailed"));
      },
    }),
  );
  if (!settings.data) return null;
  return (
    <ListGroup
      title={t("computer.settings.title")}
      {...(canChange ? {} : { footer: t("botPage.notGiven.change") })}
    >
      <Row
        wrap
        title={t("computer.settings.browserOnScreen", { name })}
        subtitle={
          <span id="computer-browser-hint">{t("computer.settings.browserHint", { name })}</span>
        }
        trailing={
          <Switch
            checked={settings.data.browserOnScreen}
            label={t("computer.settings.browserOnScreen", { name })}
            describedBy="computer-browser-hint"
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
  const { t, i18n } = useTranslation();
  const backend = status.placement.startsWith("terminal:") ? status.placement.slice(9) : null;
  const rows: [string, string][] = [
    [t("computer.details.size"), t("computer.details.sizeValue", status.size)],
    [
      t("computer.details.placement"),
      backend
        ? t("computer.details.placementSandbox", { backend })
        : t("computer.details.placementGateway"),
    ],
  ];
  if (status.memoryAvailableMb !== null) {
    rows.push([
      t("computer.details.memory"),
      t("computer.details.memoryValue", {
        value: new Intl.NumberFormat(i18n.language).format(status.memoryAvailableMb),
      }),
    ]);
  }
  if (status.missing.length)
    rows.push([t("computer.details.missing"), joinList(status.missing, i18n.language)]);
  if (status.blocker) rows.push([t("computer.details.blocker"), status.blocker]);
  return (
    <details className="card px-4 py-1">
      <summary className="cursor-pointer py-3 text-subhead font-medium">
        {t("computer.details.title")}
      </summary>
      <dl className="pb-3">
        {rows.map(([term, value]) => (
          <div key={term} className="flex gap-3 py-2 text-footnote not-first:separator-t">
            <dt className="w-36 shrink-0 text-ink-2">{term}</dt>
            <dd className="min-w-0 flex-1 break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
