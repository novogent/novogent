import {
  MAX_BACKUPS,
  serviceIdSchema,
  type AccountsOverview,
  type Backups,
  type HelperTask,
  type ModelChoice,
  type Service,
} from "@novogent/api/schemas/accounts";
import { planSummary, prettyModel } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Switch } from "@novogent/ui/components/switch";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Cpu, Image, KeyRound, Plus, Server, Sparkles, UserRound } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { useMoney } from "@/components/company/budget";
import { AddService } from "@/components/settings/add-service";
import { StatusDot } from "@/components/settings/frame";
import { ButtonRow, LinkRow, ListGroup, Row, Tile } from "@/components/settings/list";
import {
  ModelHome,
  homeSearch,
  modelSearch,
  useModelBot,
  useModelHome,
} from "@/components/settings/model-home";
import { ModelPicker } from "@/components/settings/model-picker";
import { PlanLimits } from "@/components/settings/plan-limits";
import { useBackAt, useResetText } from "@/components/settings/plan-line";
import { ServiceSheet } from "@/components/settings/service-sheet";
import { SettingsPage } from "@/components/settings/settings-page";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";
import { VoiceRow } from "@/components/voice/voice-row";
import { orpc } from "@/utils/orpc";

/** `service` opens that service's sheet, as a link to sign in to it again does. */
export const Route = createFileRoute("/_auth/settings/models")({
  validateSearch: (search: Record<string, unknown>): { home?: string; service?: string } => {
    const service = serviceIdSchema.safeParse(search.service);
    return { ...modelSearch(search), ...(service.success ? { service: service.data } : {}) };
  },
  component: ModelsScreen,
});

/** A refusal the server meant (signed out, Hermes says no) is final; only failures retry. */
const retryTransient = (count: number, error: Error) =>
  !(error instanceof ORPCError && error.status < 500) && count < 2;

function ModelsScreen() {
  const { t } = useTranslation();
  const { home } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <SettingsPage title={t("accounts.title")} intro={t("accounts.intro")} width="wide">
      <ModelHome
        home={home}
        onChange={(next) => void navigate({ search: homeSearch(next), replace: true })}
      >
        <Models />
      </ModelHome>
    </SettingsPage>
  );
}

function Models() {
  const { t } = useTranslation();
  const { home } = useModelHome();
  const overview = useQuery({
    ...orpc.accounts.overview.queryOptions({ input: { home } }),
    retry: retryTransient,
    meta: { ownErrorState: true },
  });
  const main = useModelBot();
  const mainName = main?.name ?? t("accounts.machine.defaultBot");
  const [picking, setPicking] = useState(false);
  const [helperTask, setHelperTask] = useState<HelperTask | null>(null);
  const helpers = useQuery({
    ...orpc.accounts.helpers.queryOptions({ input: { home } }),
    retry: retryTransient,
    meta: { ownErrorState: true },
  });
  const helperChoice = (task: HelperTask) =>
    helpers.data?.find((row) => row.task === task)?.choice ?? null;
  const [adding, setAdding] = useState(false);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const opened = overview.data?.services.find((each) => each.id === search.service) ?? null;
  const setOpened = (service: Service | null) =>
    void navigate({
      search: { ...homeSearch(home), ...(service ? { service: service.id } : {}) },
      replace: true,
    });
  // A model list's link to sign in again opens a service's sheet here; the picker it sat in closes.
  const [sheetFor, setSheetFor] = useState(search.service);
  if (sheetFor !== search.service) {
    setSheetFor(search.service);
    if (search.service) {
      setPicking(false);
      setHelperTask(null);
    }
  }
  const [leaving, setLeaving] = useState<Service | null>(null);

  const localLink = (
    <ListGroup>
      <LinkRow
        to="/settings/local-models"
        search={homeSearch(home)}
        icon={
          <Tile>
            <Cpu />
          </Tile>
        }
        title={t("localModels.title")}
        subtitle={t("accounts.ways.localBody")}
      />
    </ListGroup>
  );

  return (
    <>
      {overview.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : overview.isError ? (
        <LoadError
          message={t("accounts.loadError")}
          retry={t("common.retry")}
          onRetry={() => void overview.refetch()}
        />
      ) : (
        <>
          {!overview.data.canChange ? <Notice>{t("accounts.readOnly")}</Notice> : null}

          {overview.data.services.length === 0 ? (
            <>
              <EmptyState
                art={
                  <Tile>
                    <Sparkles />
                  </Tile>
                }
                title={t("accounts.empty")}
                action={
                  overview.data.canChange ? (
                    <Button variant="primary" size="lg" onClick={() => setAdding(true)}>
                      {t("accounts.add")}
                    </Button>
                  ) : undefined
                }
              >
                {t("accounts.emptyBody")}
              </EmptyState>
              {main ? (
                <ListGroup>
                  <VoiceRow botId={main.id} name={main.name} />
                </ListGroup>
              ) : null}
              {localLink}
            </>
          ) : (
            <div className="space-y-6 @2xl:space-y-4">
              <DefaultModelCard
                overview={overview.data}
                mainName={mainName}
                onChange={() => setPicking(true)}
                onOpen={setOpened}
              />
              <PlanLimits home={home} />
              <div className="grid items-start gap-6 @2xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] @2xl:gap-4">
                <div className="space-y-6 @2xl:space-y-4">
                  <ListGroup
                    title={t("accounts.servicesTitle")}
                    aside={t("accounts.hero.connected", {
                      count: overview.data.services.length,
                    })}
                    footer={t("accounts.servicesFooter")}
                  >
                    {overview.data.services.map((service) => (
                      <ServiceRow
                        key={service.id}
                        service={service}
                        onOpen={() => setOpened(service)}
                      />
                    ))}
                    {overview.data.canChange ? (
                      <ButtonRow
                        id="add-service"
                        onClick={() => setAdding(true)}
                        icon={
                          <Tile>
                            <Plus />
                          </Tile>
                        }
                        title={<span className="font-medium">{t("accounts.add")}</span>}
                      />
                    ) : null}
                  </ListGroup>
                  {overview.data.pictures.available || main ? (
                    <ListGroup>
                      {overview.data.pictures.available ? (
                        <PicturesRow
                          on={overview.data.pictures.on}
                          via={overview.data.pictures.via}
                          canChange={overview.data.canChange}
                        />
                      ) : null}
                      {main ? <VoiceRow botId={main.id} name={main.name} /> : null}
                    </ListGroup>
                  ) : null}
                  {overview.data.services.every((s) => s.kind !== "local") ? localLink : null}
                </div>

                <div className="space-y-6 @2xl:space-y-4">
                  <BackupsGroup
                    backups={overview.data.backups}
                    services={overview.data.services}
                    defaultModel={overview.data.defaultModel}
                    canChange={overview.data.canChange}
                  />
                  {helpers.data ? (
                    <ListGroup
                      title={t("accounts.helpers.title")}
                      aside={t("accounts.hero.helpersAside")}
                      footer={t("accounts.helpers.footer")}
                    >
                      {helpers.data.map((row) => {
                        const value = row.choice
                          ? prettyModel(row.choice.model)
                          : t("accounts.helpers.auto");
                        return overview.data.canChange ? (
                          <ButtonRow
                            key={row.task}
                            id={`helper-${row.task}`}
                            onClick={() => setHelperTask(row.task)}
                            chevron
                            title={t(`accounts.helpers.${row.task}`)}
                            detail={value}
                          />
                        ) : (
                          <Row
                            key={row.task}
                            title={t(`accounts.helpers.${row.task}`)}
                            detail={value}
                          />
                        );
                      })}
                    </ListGroup>
                  ) : null}
                </div>
              </div>
            </div>
          )}

          <ModelPicker
            open={picking}
            onOpenChange={setPicking}
            current={overview.data.defaultModel}
          />
          {helperTask ? (
            <ModelPicker
              open
              onOpenChange={(next) => {
                if (!next) setHelperTask(null);
              }}
              current={helperChoice(helperTask)}
              task={helperTask}
            />
          ) : null}
          <AddService open={adding} onOpenChange={setAdding} />
          <ServiceSheet
            service={opened}
            canChange={overview.data.canChange}
            onClose={() => setOpened(null)}
            onDisconnect={(service) => {
              setOpened(null);
              setLeaving(service);
            }}
          />
          <DisconnectSheet service={leaving} mainName={mainName} onClose={() => setLeaving(null)} />
        </>
      )}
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
  const heading = useId();
  const chosen = overview.defaultModel;
  const service = overview.services.find((each) => each.id === chosen?.service);
  const expired = service?.expiredSignIn ? service : null;
  return (
    <section
      aria-labelledby={heading}
      className="scheme-dark rounded-3xl bg-plate px-5.5 py-4.5 text-ink"
    >
      <div className="flex items-center gap-3">
        <h2 id={heading} className="flex-1 text-caption text-ink-2 compact:text-footnote">
          {t("accounts.defaultTitle")}
        </h2>
        {overview.canChange ? (
          <Button id="default-model" onClick={onChange}>
            {t("accounts.hero.change")}
          </Button>
        ) : null}
      </div>
      <div className="mt-0.5 flex flex-wrap items-end gap-x-3">
        <p className="min-w-0 font-heading text-large break-words compact:text-figure">
          {chosen ? prettyModel(chosen.model) : t("accounts.defaultNone")}
        </p>
        {service ? (
          <p className="pb-1 text-footnote text-ink-2 compact:pb-1.5 compact:text-subhead">
            {t("accounts.hero.via", { service: service.name })}
          </p>
        ) : null}
      </div>
      <p className="mt-1 max-w-130 text-footnote text-pretty text-ink-2 compact:text-subhead">
        {t("accounts.defaultFooter", { name: mainName })}
      </p>
      {expired ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <p
            role="status"
            className="max-w-130 min-w-0 flex-1 text-footnote font-medium text-pretty text-warning compact:text-subhead"
          >
            {t("accounts.expired.card", { service: expired.name, name: mainName })}
          </p>
          {overview.canChange ? (
            <Button id="default-sign-in" onClick={() => onOpen(expired)}>
              {t("accounts.expired.action")}
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="mt-4 grid auto-cols-fr grid-flow-col gap-5 border-t border-line pt-3.5">
        {service ? <PlanFigure service={service} /> : null}
        <SpendFigure />
        <ServicesFigure services={overview.services} />
      </div>
    </section>
  );
}

/** One figure of the default model's card: a caption over the figure, then a line under it. */
function Figure({
  caption,
  figure,
  children,
}: {
  caption: string;
  figure: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="text-caption text-ink-2 compact:text-footnote">{caption}</p>
      <p className="font-heading text-title tabular-nums">{figure}</p>
      {children}
    </div>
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
      <span
        role="img"
        aria-label={t("accounts.plan.gauge", { left: summary.left })}
        className="mt-1.5 block h-1 overflow-hidden rounded-full bg-fill-3"
      >
        <span
          className={`block h-full rounded-full ${summary.level === "low" || summary.level === "empty" ? "bg-warning" : "bg-highlight"}`}
          style={{ width: `${Math.max(4, summary.left)}%` }}
        />
      </span>
      {summary.reset ? (
        <p className="mt-1.5 text-caption text-ink-2 first-letter:uppercase compact:text-footnote">
          {resetText(summary.reset)}
        </p>
      ) : null}
    </Figure>
  );
}

/** This month's spend, which is what the Bots' models cost, against the company's monthly limit. */
function SpendFigure() {
  const { t } = useTranslation();
  const money = useMoney();
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  if (!budget.data) return null;
  const rule = budget.data.rules.find((each) => each.botId === null);
  return (
    <Figure caption={t("accounts.hero.spent")} figure={money(Math.round(budget.data.spent * 100))}>
      {rule ? (
        <p className="mt-1.5 text-caption text-ink-2 tabular-nums compact:text-footnote">
          {t("accounts.hero.limit", { limit: money(rule.limitCents) })}
        </p>
      ) : null}
    </Figure>
  );
}

/** How many services are connected, naming the one at its limit first. */
function ServicesFigure({ services }: { services: Service[] }) {
  const { t } = useTranslation();
  const backAt = useBackAt();
  const resting = services.find((service) => service.restingUntil !== null);
  return (
    <Figure caption={t("accounts.hero.services")} figure={services.length}>
      {resting?.restingUntil ? (
        <p className="mt-1.5 text-caption text-ink-2 compact:text-footnote">
          {t("accounts.hero.resting", {
            name: resting.name,
            time: backAt(resting.restingUntil),
          })}
        </p>
      ) : null}
    </Figure>
  );
}

const serviceName = (services: Service[], id: string | undefined) =>
  services.find((s) => s.id === id)?.name;

function ServiceIcon({ service }: { service: Service }) {
  const icon = {
    account: <UserRound />,
    key: <KeyRound />,
    server: <Server />,
    local: <Cpu />,
    other: <Sparkles />,
  }[service.kind];
  return <Tile>{icon}</Tile>;
}

function ServiceRow({ service, onOpen }: { service: Service; onOpen: () => void }) {
  const { t } = useTranslation();
  const { home } = useModelHome();
  const detail =
    service.kind === "key"
      ? service.keyEnding
        ? t("accounts.detail.keyEnding", { ending: service.keyEnding })
        : t("accounts.detail.key")
      : service.kind === "server"
        ? (service.host ?? t("accounts.detail.models", { count: service.models.length }))
        : service.kind === "account"
          ? t("accounts.detail.account")
          : service.kind === "local"
            ? t("accounts.detail.local")
            : t("accounts.detail.other");
  // Its plan stands in the limits above the list, so the line under the name says how it connects.
  const subtitle = service.expiredSignIn ? (
    <span className="text-warning">
      {service.expiredSignIn.account
        ? t("accounts.expired.row", { account: service.expiredSignIn.account })
        : t("accounts.expired.rowAnonymous")}
    </span>
  ) : (
    detail
  );

  if (service.kind === "local") {
    return (
      <LinkRow
        to="/settings/local-models"
        search={homeSearch(home)}
        icon={<ServiceIcon service={service} />}
        title={service.name}
        subtitle={subtitle}
        detail={<ServiceState service={service} />}
      />
    );
  }
  return (
    <ButtonRow
      id={`service-${service.id}`}
      onClick={onOpen}
      chevron
      icon={<ServiceIcon service={service} />}
      title={service.name}
      subtitle={subtitle}
      detail={<ServiceState service={service} />}
    />
  );
}

/**
 * Where a service stands, on a pill at its row's end: waiting for a sign-in again, in use, at its
 * limit until when, or ready.
 */
function ServiceState({ service }: { service: Service }) {
  const { t } = useTranslation();
  const backAt = useBackAt();
  const [tone, words] = service.expiredSignIn
    ? ["bg-warning", t("accounts.expired.action")]
    : service.restingUntil
      ? ["bg-warning", t("accounts.hero.stateResting", { time: backAt(service.restingUntil) })]
      : service.current
        ? ["bg-success", t("accounts.current")]
        : ["bg-success", t("accounts.hero.stateReady")];
  return (
    <span className="inline-flex h-6 max-w-full items-center gap-1.5 rounded-full bg-fill-1 ps-2 pe-2.5 text-caption font-medium text-ink compact:text-footnote">
      <StatusDot tone={tone} />
      <span className="truncate">{words}</span>
    </span>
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
  const queryClient = useQueryClient();
  const { home, toast } = useModelHome();
  const [picking, setPicking] = useState(false);
  const [acting, setActing] = useState<number | null>(null);
  const models = backups.models;
  const save = useMutation(
    orpc.accounts.setBackups.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.accounts.overview.key({ input: { home } }),
        });
        setPicking(false);
        setActing(null);
        toast.success(t("accounts.backups.saved"));
      },
      onError: () => toast.error(t("accounts.backups.failed")),
    }),
  );
  const write = (next: ModelChoice[], waitOutShortLimits = backups.waitOutShortLimits) =>
    save.mutate({
      home,
      models: next.map(({ service, model }) => ({ service, model })),
      waitOutShortLimits,
    });
  const move = (from: number, to: number) => {
    const next = [...models];
    const [row] = next.splice(from, 1);
    if (row) next.splice(to, 0, row);
    write(next);
  };
  const exclude = defaultModel ? [...models, defaultModel] : models;
  const position = (index: number) => (
    <span
      aria-hidden
      className="grid size-7 shrink-0 place-items-center rounded-full bg-fill-2 text-footnote font-semibold tabular-nums"
    >
      {index + 1}
    </span>
  );
  const subtitleOf = (row: Backups["models"][number]) =>
    row.ready ? serviceName(services, row.service) : t("accounts.backups.notReady");
  const shown = acting === null ? null : models[acting];

  if (!canChange && models.length === 0) return null;
  return (
    <>
      <ListGroup
        title={t("accounts.backups.title")}
        aside={models.length > 1 ? t("accounts.hero.backupsAside") : undefined}
        footer={models.length > 0 ? t("accounts.backups.footer") : t("accounts.backups.footerNone")}
      >
        {models.map((row, index) =>
          canChange ? (
            <ButtonRow
              key={`${row.service}-${row.model}`}
              id={`backup-${index}`}
              onClick={() => setActing(index)}
              chevron
              icon={position(index)}
              title={prettyModel(row.model)}
              subtitle={
                <span className={row.ready ? undefined : "text-warning"}>{subtitleOf(row)}</span>
              }
            />
          ) : (
            <Row
              key={`${row.service}-${row.model}`}
              icon={position(index)}
              title={prettyModel(row.model)}
              subtitle={subtitleOf(row)}
            />
          ),
        )}
        {canChange && models.length < MAX_BACKUPS ? (
          <ButtonRow
            id="add-backup"
            onClick={() => setPicking(true)}
            icon={
              <Tile>
                <Plus />
              </Tile>
            }
            title={<span className="font-medium">{t("accounts.backups.add")}</span>}
          />
        ) : null}
        {models.length > 0 ? (
          <Row
            title={t("accounts.backups.waitShort")}
            subtitle={t("accounts.backups.waitShortHint")}
            wrap
            trailing={
              <Switch
                checked={
                  save.isPending
                    ? (save.variables?.waitOutShortLimits ?? backups.waitOutShortLimits)
                    : backups.waitOutShortLimits
                }
                busy={save.isPending}
                disabled={!canChange || save.isPending}
                label={t("accounts.backups.waitShort")}
                onCheckedChange={(next) => write(models, next)}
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
        exclude={exclude}
        picking={save.isPending}
        onPick={(choice) => write([...models, choice])}
      />
      <Sheet
        open={shown !== undefined && shown !== null}
        onOpenChange={(open) => !open && setActing(null)}
        title={
          shown && acting !== null
            ? t("accounts.backups.actionsTitle", { n: acting + 1, model: prettyModel(shown.model) })
            : ""
        }
      >
        {acting !== null ? (
          <div className="grid gap-2 pt-2">
            <Button
              size="lg"
              disabled={acting === 0 || save.isPending}
              onClick={() => move(acting, acting - 1)}
            >
              {t("accounts.backups.moveUp")}
            </Button>
            <Button
              size="lg"
              disabled={acting === models.length - 1 || save.isPending}
              onClick={() => move(acting, acting + 1)}
            >
              {t("accounts.backups.moveDown")}
            </Button>
            <Button
              variant="quietDanger"
              size="lg"
              disabled={save.isPending}
              onClick={() => write(models.filter((_, index) => index !== acting))}
            >
              {t("accounts.backups.remove")}
            </Button>
          </div>
        ) : null}
      </Sheet>
    </>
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
  const queryClient = useQueryClient();
  const { home, toast } = useModelHome();
  const [shown, setShown] = useState<Service | null>(service);
  if (service && service !== shown) setShown(service);

  const disconnect = useMutation(
    orpc.accounts.disconnect.mutationOptions({
      onSuccess: async (_result, input) => {
        await queryClient.invalidateQueries({ queryKey: orpc.accounts.key({ input: { home } }) });
        await queryClient.invalidateQueries({ queryKey: orpc.bots.key() });
        toast.success(t("accounts.disconnected", { name: shown?.name ?? input.service }));
        onClose();
      },
      onError: () => toast.error(t("accounts.disconnectFailed", { name: shown?.name ?? "" })),
    }),
  );

  return (
    <Sheet
      open={service !== null}
      onOpenChange={(open) => !open && onClose()}
      title={t("accounts.disconnectTitle", { name: shown?.name ?? "" })}
      description={
        shown?.current
          ? t("accounts.disconnectBodyCurrent", { bot: mainName })
          : t("accounts.disconnectBody")
      }
    >
      <div className="grid gap-2 pt-2">
        <Button
          variant="danger"
          size="lg"
          busy={disconnect.isPending}
          onClick={() => shown && disconnect.mutate({ home, service: shown.id })}
        >
          {t("accounts.disconnect")}
        </Button>
        <Button size="lg" onClick={onClose}>
          {t("accounts.cancel")}
        </Button>
      </div>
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
  const queryClient = useQueryClient();
  const { home, toast } = useModelHome();
  const [ready, setReady] = useState(false);
  const set = useMutation(
    orpc.accounts.setPictures.mutationOptions({
      onSuccess: async (_result, input) => {
        await queryClient.invalidateQueries({ queryKey: orpc.accounts.key({ input: { home } }) });
        setReady(input.on);
      },
      onError: () => toast.error(t("accounts.picturesFailed")),
    }),
  );
  const status = set.isPending
    ? set.variables?.on
      ? t("accounts.picturesOn")
      : t("accounts.picturesOff")
    : ready && on
      ? t("accounts.picturesReady")
      : via
        ? t("accounts.picturesVia", { service: via })
        : undefined;
  const checked = set.isPending ? (set.variables?.on ?? on) : on;

  return (
    <Row
      icon={
        <Tile>
          <Image />
        </Tile>
      }
      title={t("accounts.pictures")}
      subtitle={<span className={set.isPending ? "text-shimmer" : undefined}>{status}</span>}
      trailing={
        <Switch
          checked={checked}
          busy={set.isPending}
          disabled={!canChange || set.isPending}
          label={t("accounts.pictures")}
          onCheckedChange={(next) => {
            setReady(false);
            set.mutate({ home, on: next });
          }}
        />
      }
    />
  );
}
