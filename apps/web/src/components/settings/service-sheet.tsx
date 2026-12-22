import type {
  Credential,
  KeyOption,
  KeyOrder,
  PlanOverage,
  Service,
  SignInOption,
  TerminalSignIn,
} from "@novogent/api/schemas/accounts";
import { prettyModel } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { KeyRound, Plus, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ChoiceList } from "@/components/choice-list";
import { ListSkeleton, LoadError } from "@/components/states";
import { useNumbers } from "@/lib/use-numbers";
import { orpc } from "@/utils/orpc";

import { KeyPanel } from "./key-panel";
import { ButtonRow, ListGroup, Row, Tile } from "./list";
import { useModelHome } from "./model-home";
import { PlanWindows, useBackAt } from "./plan-line";
import { SignInPanel, TerminalSignIns } from "./sign-in-panel";

/** The usage window the sheet sums: the company usage page's middle choice. */
const USAGE_DAYS = 30;

const ORDERS: readonly KeyOrder[] = ["inOrder", "takeTurns", "leastUsed", "random"];
const OVERAGES: readonly PlanOverage[] = ["stop", "keepGoing"];

/** Retries only failures, not the server's refusals. */
const retryTransient = (count: number, error: Error) =>
  !(error instanceof ORPCError && error.status < 500) && count < 2;

/**
 * One service up close: what is left of its plan, what it cost lately, its keys and accounts and
 * how they take turns. Everyone reads it; the person who set up Novogent also changes it.
 */
export function ServiceSheet({
  service,
  canChange,
  onClose,
  onDisconnect,
}: {
  service: Service | null;
  canChange: boolean;
  onClose: () => void;
  onDisconnect: (service: Service) => void;
}) {
  const { t } = useTranslation();
  const [shown, setShown] = useState<Service | null>(service);
  if (service && service !== shown) setShown(service);
  const id = shown?.id ?? "";
  const { home } = useModelHome();

  const detail = useQuery({
    ...orpc.accounts.service.queryOptions({ input: { home, service: id } }),
    enabled: service !== null,
    retry: retryTransient,
    meta: { ownErrorState: true },
  });

  return (
    <Sheet
      open={service !== null}
      onOpenChange={(open) => !open && onClose()}
      title={shown?.name ?? ""}
    >
      {detail.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : detail.isError ? (
        <LoadError
          message={t("accounts.service.loadError")}
          retry={t("common.retry")}
          onRetry={() => void detail.refetch()}
        />
      ) : (
        <div className="space-y-7">
          <PlanSection service={detail.data.service} />
          <UsageSection service={detail.data.service.id} />
          <CredentialsSection
            service={detail.data.service}
            credentials={detail.data.credentials}
            canChange={canChange}
            keyOption={detail.data.key}
            signIn={detail.data.signIn}
            terminal={detail.data.terminal}
          />
          {detail.data.credentials.length > 1 ? (
            <OrderSection
              service={detail.data.service.id}
              order={detail.data.order}
              canChange={canChange}
            />
          ) : null}
          {detail.data.overage ? (
            <OverageSection overage={detail.data.overage} canChange={canChange} />
          ) : null}
          {canChange && detail.data.service.removable ? (
            <Button
              id="service-disconnect"
              variant="quietDanger"
              size="lg"
              onClick={() => onDisconnect(detail.data.service)}
            >
              {t("accounts.disconnect")}
            </Button>
          ) : null}
        </div>
      )}
    </Sheet>
  );
}

function SectionTitle({ children }: { children: string }) {
  return <h3 className="px-4 pb-2 text-footnote font-semibold text-ink-2">{children}</h3>;
}

/** What is left of the plan: each window, each account's when there are several, and rests. */
function PlanSection({ service }: { service: Service }) {
  const { t } = useTranslation();
  const backAt = useBackAt();
  const states = service.planAccounts;

  return (
    <section>
      <SectionTitle>{t("accounts.service.planTitle")}</SectionTitle>
      <div className="space-y-3 rounded-xl bg-fill-1 p-4">
        {service.expiredSignIn ? (
          <p role="status" className="text-subhead font-medium text-pretty text-warning">
            {service.expiredSignIn.account
              ? t("accounts.expired.sheet", {
                  account: service.expiredSignIn.account,
                  name: service.name,
                })
              : t("accounts.expired.sheetAnonymous", { name: service.name })}
          </p>
        ) : null}
        {service.restingUntil ? (
          <p role="status" className="text-subhead font-medium text-warning">
            {t("accounts.plan.resting", { time: backAt(service.restingUntil) })}
          </p>
        ) : null}
        {states.length > 0 ? (
          <ol className="space-y-4">
            {states.map((account, index) => (
              <li key={index} className="space-y-2">
                <p className="flex items-baseline gap-2 text-subhead">
                  <span className="font-medium">
                    {t("accounts.service.accountName", { n: index + 1 })}
                  </span>
                  <span className="text-footnote text-ink-2">
                    {t(`accounts.service.accountState.${account.state}`)}
                    {account.state === "limited" && account.resetsAt
                      ? ` · ${t("accounts.service.backOn", { time: backAt(account.resetsAt) })}`
                      : null}
                  </span>
                </p>
                {account.windows.length > 0 ? <PlanWindows windows={account.windows} /> : null}
              </li>
            ))}
          </ol>
        ) : service.plan.length > 0 ? (
          <PlanWindows windows={service.plan} />
        ) : service.planLast ? (
          <>
            <p className="text-footnote text-ink-2">
              {t("accounts.limits.readAt", { time: backAt(service.planLast.readAt) })}
            </p>
            <PlanWindows windows={service.planLast.windows} />
          </>
        ) : service.restingUntil || service.expiredSignIn ? null : (
          <p className="text-footnote text-pretty text-ink-2">
            {t("accounts.service.planNone", { name: service.name })}
          </p>
        )}
        {service.restingModels.length > 0 ? (
          <ul className="space-y-1 text-footnote text-ink-2">
            {service.restingModels.map((row) => (
              <li key={row.model}>
                {t("accounts.plan.restingModel", {
                  model: prettyModel(row.model),
                  time: backAt(row.until),
                })}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

/** What the service cost every Bot over the last 30 days, from the company's usage. */
function UsageSection({ service }: { service: string }) {
  const { t } = useTranslation();
  const numbers = useNumbers();
  const usage = useQuery({
    ...orpc.budget.usage.queryOptions({ input: { days: USAGE_DAYS } }),
    meta: { ownErrorState: true },
  });
  if (usage.isError) return null;
  const line = usage.data?.byService.find((row) => row.service === service);
  const tokens = line ? line.tokens.input + line.tokens.output : 0;

  return (
    <section>
      <SectionTitle>{t("accounts.service.usageTitle")}</SectionTitle>
      {usage.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={1} />
      ) : !line || (line.calls === 0 && tokens === 0) ? (
        <p className="rounded-xl bg-fill-1 px-4 py-3 text-footnote text-ink-2">
          {t("accounts.service.usageNone")}
        </p>
      ) : (
        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xl bg-line">
          {[
            {
              label: t("accounts.service.usageCost"),
              value:
                line.cost === 0 && line.calls > 0
                  ? t("accounts.service.usageIncluded")
                  : numbers.cost(line.cost),
            },
            { label: t("accounts.service.usageCalls"), value: numbers.count(line.calls) },
            { label: t("accounts.service.usageTokens"), value: numbers.count(tokens) },
          ].map((cell) => (
            <div key={cell.label} className="min-w-0 bg-fill-1 px-3 py-2.5">
              <dt className="truncate text-caption text-ink-2">{cell.label}</dt>
              <dd className="truncate text-subhead font-semibold tabular-nums">{cell.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <Link
        to="/company/usage"
        search={{}}
        className={cn(buttonVariants({ variant: "accent", size: "sm" }), "ms-1 mt-2")}
      >
        {t("accounts.service.usageAll")}
      </Link>
    </section>
  );
}

/** The service's keys and accounts, each with its state; another key or sign-in is added here. */
function CredentialsSection({
  service,
  credentials,
  canChange,
  keyOption,
  signIn,
  terminal,
}: {
  service: Service;
  credentials: Credential[];
  canChange: boolean;
  keyOption: KeyOption | null;
  signIn: SignInOption | null;
  terminal: TerminalSignIn | null;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { home, toast } = useModelHome();
  // An expired sign-in opens on the way to sign in again, since that is why the owner came.
  const [adding, setAdding] = useState<"key" | "account" | null>(
    canChange && service.expiredSignIn && (signIn || terminal) ? "account" : null,
  );
  const [confirming, setConfirming] = useState<Credential | null>(null);
  const confirm = useRef<HTMLDivElement>(null);
  const accounts = credentials.filter((c) => c.kind === "account").length;

  // The question opens below the list; focus follows so the next key press answers it.
  useEffect(() => {
    if (confirming) confirm.current?.focus();
  }, [confirming]);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: orpc.accounts.key({ input: { home } }) });
    await queryClient.invalidateQueries({ queryKey: orpc.bots.key() });
  };
  const remove = useMutation(
    orpc.accounts.removeCredential.mutationOptions({
      onSuccess: async () => {
        setConfirming(null);
        await refresh();
        toast.success(t("accounts.service.removed"));
      },
      onError: () => toast.error(t("accounts.service.removeFailed")),
    }),
  );

  const titleOf = (credential: Credential, index: number) => {
    if (credential.kind === "account") {
      return accounts > 1
        ? t("accounts.service.accountName", { n: index + 1 })
        : t("accounts.service.account");
    }
    return credential.ending
      ? t("accounts.detail.keyEnding", { ending: credential.ending })
      : t("accounts.detail.key");
  };
  const subtitleOf = (credential: Credential) => {
    const state = t(`accounts.service.credentialState.${credential.state}`);
    return credential.uses > 0
      ? `${state} · ${t("accounts.service.uses", { count: credential.uses })}`
      : state;
  };
  const accountIndex = (credential: Credential) =>
    credentials.filter((c) => c.kind === "account").indexOf(credential);

  return (
    <section className="space-y-3">
      <ListGroup
        title={t("accounts.service.credentialsTitle")}
        footer={
          credentials.length > 0
            ? t("accounts.service.credentialsFooter", { name: service.name })
            : undefined
        }
      >
        {credentials.length === 0 ? (
          <Row title={t("accounts.service.credentialsNone")} wrap />
        ) : (
          credentials.map((credential) => (
            <Row
              key={credential.id}
              icon={<Tile>{credential.kind === "account" ? <UserRound /> : <KeyRound />}</Tile>}
              title={titleOf(credential, accountIndex(credential))}
              subtitle={
                <span className={credential.state === "ok" ? undefined : "text-warning"}>
                  {subtitleOf(credential)}
                </span>
              }
              trailing={
                canChange ? (
                  <Button
                    size="sm"
                    onClick={() => setConfirming(credential)}
                    disabled={remove.isPending}
                    data-action="remove-credential"
                  >
                    {t("accounts.service.removeCredential")}
                    <span className="sr-only">
                      {" "}
                      {titleOf(credential, accountIndex(credential))}
                    </span>
                  </Button>
                ) : undefined
              }
            />
          ))
        )}
        {canChange && keyOption ? (
          <ButtonRow
            id="service-add-key"
            onClick={() => setAdding(adding === "key" ? null : "key")}
            icon={
              <Plus className="mx-1.25 size-5 shrink-0 text-accent" strokeWidth={2} aria-hidden />
            }
            title={<span className="font-medium">{t("accounts.service.addKey")}</span>}
          />
        ) : null}
        {canChange && (signIn || terminal) ? (
          <ButtonRow
            id="service-sign-in"
            onClick={() => setAdding(adding === "account" ? null : "account")}
            icon={
              <UserRound
                className="mx-1.25 size-5 shrink-0 text-accent"
                strokeWidth={2}
                aria-hidden
              />
            }
            title={
              <span className="font-medium">
                {service.expiredSignIn
                  ? t("accounts.expired.action")
                  : t("accounts.service.signInAgain")}
              </span>
            }
          />
        ) : null}
      </ListGroup>

      {confirming ? (
        <div
          ref={confirm}
          tabIndex={-1}
          role="group"
          aria-labelledby="remove-credential-title"
          className="space-y-3 rounded-xl bg-fill-1 p-4 outline-none"
        >
          <div>
            <p id="remove-credential-title" className="text-body font-medium">
              {t("accounts.service.removeTitle", {
                what:
                  confirming.kind === "account"
                    ? t("accounts.service.removeWhatAccount")
                    : t("accounts.service.removeWhatKey"),
              })}
            </p>
            <p className="mt-0.5 text-footnote text-pretty text-ink-2">
              {credentials.length === 1
                ? t("accounts.service.removeBodyLast", { name: service.name })
                : t("accounts.service.removeBody", { name: service.name })}
            </p>
          </div>
          <Button
            variant="danger"
            size="lg"
            busy={remove.isPending}
            onClick={() => remove.mutate({ home, service: service.id, id: confirming.id })}
          >
            {t("accounts.service.removeCredential")}
          </Button>
          <Button size="lg" onClick={() => setConfirming(null)}>
            {t("accounts.cancel")}
          </Button>
        </div>
      ) : null}

      {adding === "key" && keyOption ? (
        <div className="space-y-3 rounded-xl bg-fill-1 p-4">
          <p className="text-footnote text-pretty text-ink-2">{t("accounts.service.addKeyHint")}</p>
          <KeyPanel
            ways={[keyOption]}
            onConnected={(_name, verified) => {
              setAdding(null);
              void refresh();
              toast.success(t("accounts.service.keyAdded"), {
                description: verified ? undefined : t("accounts.key.unverified"),
              });
            }}
          />
        </div>
      ) : null}

      {adding === "account" && !signIn && terminal ? (
        <div className="rounded-xl bg-fill-1 px-4 pb-4">
          <TerminalSignIns rows={[terminal]} />
        </div>
      ) : null}

      {adding === "account" && signIn ? (
        <div className="space-y-3 rounded-xl bg-fill-1 p-4">
          {signIn.connected && !service.expiredSignIn ? (
            <p className="text-footnote text-pretty text-ink-2">
              {t("accounts.service.signInAgainHint", { name: service.name })}
            </p>
          ) : null}
          <SignInPanel
            ways={[signIn]}
            onConnected={(name) => {
              setAdding(null);
              void refresh();
              toast.success(t("accounts.connectedName", { name }));
            }}
          />
        </div>
      ) : null}
    </section>
  );
}

/** How the keys and accounts take turns once there is more than one. */
function OrderSection({
  service,
  order,
  canChange,
}: {
  service: string;
  order: KeyOrder;
  canChange: boolean;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { home, toast } = useModelHome();
  const [chosen, setChosen] = useState(order);
  const save = useMutation(
    orpc.accounts.setKeyOrder.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.accounts.service.key({ input: { home } }),
        });
        toast.success(t("accounts.service.orderSaved"));
      },
      onError: () => {
        setChosen(order);
        toast.error(t("accounts.failed"));
      },
    }),
  );

  if (!canChange) {
    return (
      <ListGroup
        title={t("accounts.service.orderTitle")}
        footer={t("accounts.service.orderFooter")}
      >
        <Row
          title={t(`accounts.service.order.${order}`)}
          subtitle={t(`accounts.service.order.${order}Hint`)}
        />
      </ListGroup>
    );
  }
  return (
    <section className="space-y-2">
      <ChoiceList
        legend={t("accounts.service.orderTitle")}
        value={chosen}
        options={ORDERS.map((value) => ({
          value,
          label: t(`accounts.service.order.${value}`),
          hint: t(`accounts.service.order.${value}Hint`),
        }))}
        onChange={(next) => {
          setChosen(next);
          save.mutate({ home, service, order: next });
        }}
      />
      <p className="px-4 text-footnote text-pretty text-ink-2">
        {t("accounts.service.orderFooter")}
      </p>
    </section>
  );
}

/** What every Bot on the plan does once it is used up: stop, or go on into paid extra usage. */
function OverageSection({ overage, canChange }: { overage: PlanOverage; canChange: boolean }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { home, toast } = useModelHome();
  const [chosen, setChosen] = useState(overage);
  const save = useMutation(
    orpc.accounts.setPlanOverage.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.accounts.service.key({ input: { home } }),
        });
        toast.success(t("accounts.service.overageSaved"));
      },
      onError: () => {
        setChosen(overage);
        toast.error(t("accounts.failed"));
      },
    }),
  );

  if (!canChange) {
    return (
      <ListGroup
        title={t("accounts.service.overageTitle")}
        footer={t("accounts.service.overageFooter")}
      >
        <Row
          title={t(`accounts.service.overage.${overage}`)}
          subtitle={t(`accounts.service.overage.${overage}Hint`)}
        />
      </ListGroup>
    );
  }
  return (
    <section id="service-overage" className="space-y-2">
      <ChoiceList
        legend={t("accounts.service.overageTitle")}
        value={chosen}
        options={OVERAGES.map((value) => ({
          value,
          label: t(`accounts.service.overage.${value}`),
          hint: t(`accounts.service.overage.${value}Hint`),
        }))}
        onChange={(next) => {
          setChosen(next);
          save.mutate({ home, overage: next });
        }}
      />
      <p className="px-4 text-footnote text-pretty text-ink-2">
        {t("accounts.service.overageFooter")}
      </p>
    </section>
  );
}
