import {
  type AccountsOverview,
  type Backups,
  type HelperTask,
  MAX_BACKUPS,
  type ModelChoice,
  type Service,
  serviceIdSchema,
} from "@novogent/api/schemas/accounts";
import { planSummary, prettyModel } from "@novogent/core";
import {
  useAccountsOverview,
  useApi,
  useBackupModels,
  useDefaultModel,
  useDisconnect,
  useHelperModels,
  usePicturesSwitch,
  useResetText,
  useServiceWords,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Menu } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowDown,
  ArrowUp,
  Cpu,
  Image,
  Info,
  KeyRound,
  type LucideIcon,
  Plus,
  Server,
  Sparkles,
  Trash2,
  UserRound,
} from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { ScopedTheme } from "uniwind";

import { useMoney } from "@/components/company/budget";
import { AddService, localModelsPath } from "@/components/settings/add-service";
import { StatusDot } from "@/components/settings/frame";
import {
  ModelHome,
  modelSearch,
  useModelBot,
  useModelHome,
} from "@/components/settings/model-home";
import { ModelPicker } from "@/components/settings/model-picker";
import { PlanLimits } from "@/components/settings/plan-limits";
import { Gauge, sentence } from "@/components/settings/plan-line";
import { ServiceSheet } from "@/components/settings/service-sheet";
import { SettingsPage } from "@/components/settings/settings-page";
import { VoiceRow } from "@/components/voice/voice-row";
import { go } from "@/lib/go";

/** `service` opens that service's sheet, as a link to sign in to it again does. */
export default function ModelsScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ home?: string; service?: string }>();
  const router = useRouter();
  const { home } = modelSearch(params);
  const service = serviceIdSchema.safeParse(params.service);
  return (
    <SettingsPage title={t("accounts.title")} intro={t("accounts.intro")}>
      <ModelHome
        home={home}
        onChange={(next) =>
          router.setParams({ home: next === "primary" ? undefined : next, service: undefined })
        }
      >
        <Models
          asked={service.success ? service.data : undefined}
          onAsk={(next) => router.setParams({ service: next })}
        />
      </ModelHome>
    </SettingsPage>
  );
}

function Models({
  asked,
  onAsk,
}: {
  asked: string | undefined;
  onAsk: (service: string | undefined) => void;
}) {
  const { t } = useTranslation();
  const { home } = useModelHome();
  const overview = useAccountsOverview(home);
  const main = useModelBot();
  const mainName = main?.name ?? t("accounts.machine.defaultBot");
  const [picking, setPicking] = useState(false);
  const [helperTask, setHelperTask] = useState<HelperTask | null>(null);
  const helpers = useHelperModels(home);
  const [adding, setAdding] = useState(false);
  const opened = overview.data?.services.find((each) => each.id === asked) ?? null;
  const setOpened = (service: Service) => onAsk(service.id);
  // A model list's link to sign in again opens a service's sheet here; the picker it sat in closes.
  const [sheetFor, setSheetFor] = useState(asked);
  if (sheetFor !== asked) {
    setSheetFor(asked);
    if (asked) {
      setPicking(false);
      setHelperTask(null);
    }
  }
  const [leaving, setLeaving] = useState<Service | null>(null);

  const localLink = (
    <ListGroup>
      <Row
        testID="local-models"
        leading={<Tile icon={Cpu} />}
        title={t("localModels.title")}
        subtitle={t("accounts.ways.localBody")}
        opens
        onPress={() => go(localModelsPath(home))}
      />
    </ListGroup>
  );

  if (overview.isPending) return <ListSkeleton rows={3} />;
  if (overview.isError)
    return <LoadError message={t("accounts.loadError")} onRetry={() => void overview.refetch()} />;
  const { services, canChange, pictures, backups, defaultModel } = overview.data;
  return (
    <>
      {canChange ? null : <Notice icon={Info}>{t("accounts.readOnly")}</Notice>}

      {services.length === 0 ? (
        <>
          <EmptyState
            art={<Tile icon={Sparkles} />}
            title={t("accounts.empty")}
            body={t("accounts.emptyBody")}
            action={
              canChange ? (
                <Button
                  testID="add-service"
                  variant="primary"
                  size="lg"
                  onPress={() => setAdding(true)}
                >
                  {t("accounts.add")}
                </Button>
              ) : undefined
            }
          />
          {main ? (
            <ListGroup>
              <VoiceRow botId={main.id} name={main.name} />
            </ListGroup>
          ) : null}
          {localLink}
        </>
      ) : (
        <>
          <DefaultModelCard
            overview={overview.data}
            mainName={mainName}
            onChange={() => setPicking(true)}
            onOpen={setOpened}
          />
          <PlanLimits home={home} />
          <ListGroup
            title={t("accounts.servicesTitle")}
            aside={t("accounts.hero.connected", { count: services.length })}
            footer={t("accounts.servicesFooter")}
          >
            {services.map((service) => (
              <ServiceRow key={service.id} service={service} onOpen={() => setOpened(service)} />
            ))}
            {canChange ? (
              <Row
                testID="add-service"
                leading={<Tile icon={Plus} />}
                title={t("accounts.add")}
                onPress={() => setAdding(true)}
              />
            ) : null}
          </ListGroup>
          {pictures.available || main ? (
            <ListGroup>
              {pictures.available ? (
                <PicturesRow on={pictures.on} via={pictures.via} canChange={canChange} />
              ) : null}
              {main ? <VoiceRow botId={main.id} name={main.name} /> : null}
            </ListGroup>
          ) : null}
          {services.every((service) => service.kind !== "local") ? localLink : null}
          <BackupsGroup
            backups={backups}
            services={services}
            defaultModel={defaultModel}
            canChange={canChange}
          />
          {helpers.data ? (
            <ListGroup
              title={t("accounts.helpers.title")}
              aside={t("accounts.hero.helpersAside")}
              footer={t("accounts.helpers.footer")}
            >
              {helpers.data.map((row) => (
                <Row
                  key={row.task}
                  testID={`helper-${row.task}`}
                  title={t(`accounts.helpers.${row.task}`)}
                  detail={row.choice ? prettyModel(row.choice.model) : t("accounts.helpers.auto")}
                  opens={canChange}
                  onPress={canChange ? () => setHelperTask(row.task) : undefined}
                />
              ))}
            </ListGroup>
          ) : null}
        </>
      )}

      <ModelPicker open={picking} onOpenChange={setPicking} current={defaultModel} />
      {helperTask ? (
        <ModelPicker
          open
          onOpenChange={(next) => {
            if (!next) setHelperTask(null);
          }}
          current={helpers.data?.find((row) => row.task === helperTask)?.choice ?? null}
          task={helperTask}
        />
      ) : null}
      <AddService open={adding} onOpenChange={setAdding} />
      <ServiceSheet
        service={opened}
        canChange={canChange}
        onClose={() => onAsk(undefined)}
        onDisconnect={setLeaving}
      />
      <DisconnectSheet service={leaving} mainName={mainName} onClose={() => setLeaving(null)} />
    </>
  );
}

/**
 * The default model on the ink: its name over the service it comes through and what it is for,
 * then what is left of that service's plan, this month's spend against the company's limit and
 * how many services are connected. When that service's sign-in expired, it says so and opens the
 * service, where the owner signs in again.
 */
function DefaultModelCard({
  overview,
  mainName,
  onChange,
  onOpen,
}: {
  overview: AccountsOverview;
  mainName: string;
  onChange: () => void;
  onOpen: (service: Service) => void;
}) {
  const { t } = useTranslation();
  const card = useDefaultModel(overview, mainName);
  const { service, expired } = card;
  return (
    <ScopedTheme theme="dark">
      <View className="gap-1 rounded-3xl bg-plate px-5 py-4">
        <View className="flex-row items-center gap-3">
          <Text size="footnote" tone="ink-2" accessibilityRole="header" className="flex-1">
            {t("accounts.defaultTitle")}
          </Text>
          {overview.canChange ? (
            <Button testID="default-model" onPress={onChange}>
              {t("accounts.hero.change")}
            </Button>
          ) : null}
        </View>
        <Text size="large">{card.model}</Text>
        {card.via ? (
          <Text size="footnote" tone="ink-2">
            {card.via}
          </Text>
        ) : null}
        <Text size="footnote" tone="ink-2">
          {t("accounts.defaultFooter", { name: mainName })}
        </Text>
        {expired ? (
          <View className="items-start gap-2 pt-2">
            <Text size="footnote" tone="warning" strong accessibilityLiveRegion="polite">
              {card.expiredWords}
            </Text>
            {overview.canChange ? (
              <Button testID="default-sign-in" onPress={() => onOpen(expired)}>
                {t("accounts.expired.action")}
              </Button>
            ) : null}
          </View>
        ) : null}
        <View className="mt-3 flex-row flex-wrap gap-x-5 gap-y-4 border-t border-line pt-3.5">
          {service ? <PlanFigure service={service} /> : null}
          <SpendFigure />
          <ServicesFigure count={overview.services.length} resting={card.resting} />
        </View>
      </View>
    </ScopedTheme>
  );
}

/** One figure of the default model's card: a caption over the figure, then a line under it. */
function Figure({
  caption,
  figure,
  children,
}: {
  caption: string;
  figure: string;
  children?: ReactNode;
}) {
  return (
    <View className="min-w-24 flex-1">
      <Text size="caption" tone="ink-2">
        {caption}
      </Text>
      <Text size="title" className="tabular-nums">
        {figure}
      </Text>
      {children}
    </View>
  );
}

function FigureLine({ children }: { children: string }) {
  return (
    <Text size="caption" tone="ink-2" className="pt-1 tabular-nums">
      {children}
    </Text>
  );
}

/** What is left of the default service's plan in its tightest window, and when it starts again. */
function PlanFigure({ service }: { service: Service }) {
  const { t } = useTranslation();
  const resetText = useResetText();
  const summary = planSummary(service.plan, new Date());
  if (!summary) return null;
  return (
    <Figure
      caption={
        summary.period
          ? t("accounts.hero.planPeriod", { period: t(`accounts.window.${summary.period}`) })
          : t("accounts.hero.plan")
      }
      figure={t("accounts.window.left", { left: summary.left })}
    >
      <View className="pt-1">
        <Gauge left={summary.left} wide highlight />
      </View>
      {summary.reset ? <FigureLine>{sentence(resetText(summary.reset))}</FigureLine> : null}
    </Figure>
  );
}

/** This month's spend, which is what the Bots' models cost, against the company's monthly limit. */
function SpendFigure() {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const money = useMoney();
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  if (!budget.data) return null;
  const rule = budget.data.rules.find((each) => each.botId === null);
  return (
    <Figure caption={t("accounts.hero.spent")} figure={money(Math.round(budget.data.spent * 100))}>
      {rule ? (
        <FigureLine>{t("accounts.hero.limit", { limit: money(rule.limitCents) })}</FigureLine>
      ) : null}
    </Figure>
  );
}

/** How many services are connected, naming the one at its limit first. */
function ServicesFigure({ count, resting }: { count: number; resting: string | null }) {
  const { t } = useTranslation();
  return (
    <Figure caption={t("accounts.hero.services")} figure={String(count)}>
      {resting ? <FigureLine>{resting}</FigureLine> : null}
    </Figure>
  );
}

const SERVICE_ICONS: Record<Service["kind"], LucideIcon> = {
  account: UserRound,
  key: KeyRound,
  server: Server,
  local: Cpu,
  other: Sparkles,
};

/** A service with where it stands: waiting for a sign-in again, in use, at its limit, or ready. */
function ServiceRow({ service, onOpen }: { service: Service; onOpen: () => void }) {
  const { home } = useModelHome();
  const words = useServiceWords();
  const state = words.state(service);
  return (
    <Row
      testID={`service-${service.id}`}
      leading={<Tile icon={SERVICE_ICONS[service.kind]} />}
      title={service.name}
      subtitle={words.line(service)}
      subtitleTone={service.expiredSignIn ? "warning" : "ink-2"}
      detail={state.words}
      trailing={<StatusDot tone={state.tone} />}
      opens
      onPress={service.kind === "local" ? () => go(localModelsPath(home)) : onOpen}
    />
  );
}

/**
 * The models every Bot switches to, in order, when its own model cannot answer, and whether a
 * limit that ends within minutes is waited out instead.
 */
function BackupsGroup({
  backups,
  services,
  defaultModel,
  canChange,
}: {
  backups: Backups;
  services: Service[];
  defaultModel: ModelChoice | null;
  canChange: boolean;
}) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const [acting, setActing] = useState<number | null>(null);
  const models = backups.models;
  const list = useBackupModels(useModelHome(), backups, services, defaultModel, () => {
    setPicking(false);
    setActing(null);
  });
  // The menu keeps its words while it leaves.
  const [last, setLast] = useState(0);
  if (acting !== null && acting !== last) setLast(acting);
  const shown = models[last];

  if (!canChange && models.length === 0) return null;
  return (
    <>
      <ListGroup
        title={t("accounts.backups.title")}
        aside={models.length > 1 ? t("accounts.hero.backupsAside") : undefined}
        footer={models.length > 0 ? t("accounts.backups.footer") : t("accounts.backups.footerNone")}
      >
        {models.map((row, index) => (
          <Row
            key={`${row.service}-${row.model}`}
            testID={`backup-${index}`}
            leading={<Position index={index} />}
            title={prettyModel(row.model)}
            subtitle={list.lineOf(row)}
            subtitleTone={row.ready ? "ink-2" : "warning"}
            opens={canChange}
            onPress={canChange ? () => setActing(index) : undefined}
          />
        ))}
        {canChange && models.length < MAX_BACKUPS ? (
          <Row
            testID="add-backup"
            leading={<Tile icon={Plus} />}
            title={t("accounts.backups.add")}
            onPress={() => setPicking(true)}
          />
        ) : null}
        {models.length > 0 ? (
          <Row
            title={t("accounts.backups.waitShort")}
            subtitle={t("accounts.backups.waitShortHint")}
            trailing={
              <Switch
                testID="backup-wait"
                checked={list.waits}
                busy={list.busy}
                disabled={!canChange}
                label={t("accounts.backups.waitShort")}
                onCheckedChange={list.setWaits}
              />
            }
          />
        ) : null}
      </ListGroup>

      <ModelPicker
        open={picking}
        onOpenChange={setPicking}
        current={null}
        title={t("accounts.backups.pickTitle")}
        exclude={list.exclude}
        picking={list.busy}
        onPick={list.add}
      />
      <Menu
        open={acting !== null}
        onClose={() => setActing(null)}
        title={
          shown
            ? t("accounts.backups.actionsTitle", { n: last + 1, model: prettyModel(shown.model) })
            : ""
        }
        actions={[
          {
            label: t("accounts.backups.moveUp"),
            icon: ArrowUp,
            disabled: last === 0 || list.busy,
            onPress: () => list.move(last, last - 1),
          },
          {
            label: t("accounts.backups.moveDown"),
            icon: ArrowDown,
            disabled: last === models.length - 1 || list.busy,
            onPress: () => list.move(last, last + 1),
          },
          {
            label: t("accounts.backups.remove"),
            icon: Trash2,
            danger: true,
            disabled: list.busy,
            onPress: () => list.remove(last),
          },
        ]}
      />
    </>
  );
}

/** Which backup a model is: the first is tried first. */
function Position({ index }: { index: number }) {
  return (
    <View className="size-8 items-center justify-center rounded-full bg-fill-2">
      <Text size="footnote" strong maxFontSizeMultiplier={1.2} className="tabular-nums">
        {String(index + 1)}
      </Text>
    </View>
  );
}

function DisconnectSheet({
  service,
  mainName,
  onClose,
}: {
  service: Service | null;
  mainName: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const scope = useModelHome();
  const [shown, setShown] = useState<Service | null>(service);
  if (service && service !== shown) setShown(service);
  const disconnect = useDisconnect(scope, shown, onClose);
  return (
    <Sheet
      open={service !== null}
      onClose={onClose}
      title={t("accounts.disconnectTitle", { name: shown?.name ?? "" })}
    >
      <View className="gap-3 px-5 pb-2">
        <Text size="subhead" tone="ink-2">
          {shown?.current
            ? t("accounts.disconnectBodyCurrent", { bot: mainName })
            : t("accounts.disconnectBody")}
        </Text>
        <Button
          testID="disconnect-confirm"
          variant="danger"
          size="lg"
          busy={disconnect.busy}
          onPress={disconnect.run}
        >
          {t("accounts.disconnect")}
        </Button>
        <Button size="lg" onPress={onClose}>
          {t("accounts.cancel")}
        </Button>
      </View>
    </Sheet>
  );
}

function PicturesRow({
  on,
  via,
  canChange,
}: {
  on: boolean;
  via: string | null;
  canChange: boolean;
}) {
  const { t } = useTranslation();
  const pictures = usePicturesSwitch(useModelHome(), { on, via });
  return (
    <Row
      leading={<Tile icon={Image} />}
      title={t("accounts.pictures")}
      subtitle={pictures.line}
      trailing={
        <Switch
          testID="pictures"
          checked={pictures.checked}
          busy={pictures.busy}
          disabled={!canChange}
          label={t("accounts.pictures")}
          onCheckedChange={pictures.set}
        />
      }
    />
  );
}
