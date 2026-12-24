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
import {
  useBackAt,
  useCredentials,
  useKeyOrder,
  usePlanOverage,
  useServiceDetail,
  useServiceUsage,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Card, ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { KeyRound, Plus, UserRound } from "lucide-react-native";
import { type ReactNode, useRef, useState } from "react";
import { View } from "react-native";

import { ChoiceList } from "@/components/choice-list";
import { go, type Path } from "@/lib/go";

import { KeyPanel } from "./key-panel";
import { useModelHome } from "./model-home";
import { PlanWindows } from "./plan-line";
import { SignInPanel, TerminalSignIns } from "./sign-in-panel";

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
  /** Runs once the sheet has left, so it can open one of its own. */
  onDisconnect: (service: Service) => void;
}) {
  const { t } = useTranslation();
  const [shown, setShown] = useState<Service | null>(service);
  if (service && service !== shown) setShown(service);
  const { home } = useModelHome();
  const next = useRef<(() => void) | null>(null);
  const leave = (then: () => void) => {
    next.current = then;
    onClose();
  };

  const detail = useServiceDetail(home, service?.id ?? undefined);

  return (
    <Sheet
      open={service !== null}
      onClose={onClose}
      onGone={() => {
        const then = next.current;
        next.current = null;
        then?.();
      }}
      title={shown?.name ?? ""}
    >
      <View className="gap-6 px-4 pt-1 pb-2">
        {detail.isPending ? (
          <ListSkeleton rows={3} />
        ) : !detail.data ? (
          <LoadError message={t("accounts.service.loadError")} onRetry={detail.refetch} />
        ) : (
          <ServiceBody
            key={detail.data.service.id}
            detail={detail.data}
            canChange={canChange}
            onPage={(path) => leave(() => go(path))}
            onDisconnect={(leaving) => leave(() => onDisconnect(leaving))}
          />
        )}
      </View>
    </Sheet>
  );
}

function ServiceBody({
  detail,
  canChange,
  onPage,
  onDisconnect,
}: {
  detail: NonNullable<ReturnType<typeof useServiceDetail>["data"]>;
  canChange: boolean;
  onPage: (path: Path) => void;
  onDisconnect: (service: Service) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <PlanSection service={detail.service} />
      <UsageSection service={detail.service.id} onPage={onPage} />
      <CredentialsSection
        service={detail.service}
        credentials={detail.credentials}
        canChange={canChange}
        keyOption={detail.key}
        signIn={detail.signIn}
        terminal={detail.terminal}
      />
      {detail.credentials.length > 1 ? (
        <OrderSection service={detail.service.id} order={detail.order} canChange={canChange} />
      ) : null}
      {detail.overage ? <OverageSection overage={detail.overage} canChange={canChange} /> : null}
      {canChange && detail.service.removable ? (
        <Button
          testID="service-disconnect"
          variant="quietDanger"
          size="lg"
          onPress={() => onDisconnect(detail.service)}
        >
          {t("accounts.disconnect")}
        </Button>
      ) : null}
    </>
  );
}

function Status({ children }: { children: string }) {
  return (
    <Text size="subhead" tone="warning" strong accessibilityLiveRegion="polite">
      {children}
    </Text>
  );
}

/** What is left of the plan: each window, each account's when there are several, and rests. */
function PlanSection({ service }: { service: Service }) {
  const { t } = useTranslation();
  const backAt = useBackAt();
  const states = service.planAccounts;

  return (
    <ListGroup title={t("accounts.service.planTitle")}>
      <View className="gap-3 px-4 py-3">
        {service.expiredSignIn ? (
          <Status>
            {service.expiredSignIn.account
              ? t("accounts.expired.sheet", {
                  account: service.expiredSignIn.account,
                  name: service.name,
                })
              : t("accounts.expired.sheetAnonymous", { name: service.name })}
          </Status>
        ) : null}
        {service.restingUntil ? (
          <Status>{t("accounts.plan.resting", { time: backAt(service.restingUntil) })}</Status>
        ) : null}
        {states.length > 0 ? (
          states.map((account, index) => (
            <View key={index} className="gap-2">
              <View className="flex-row flex-wrap items-baseline gap-x-2">
                <Text size="subhead" strong>
                  {t("accounts.service.accountName", { n: index + 1 })}
                </Text>
                <Text size="footnote" tone="ink-2">
                  {[
                    t(`accounts.service.accountState.${account.state}`),
                    ...(account.state === "limited" && account.resetsAt
                      ? [t("accounts.service.backOn", { time: backAt(account.resetsAt) })]
                      : []),
                  ].join(" · ")}
                </Text>
              </View>
              {account.windows.length > 0 ? <PlanWindows windows={account.windows} /> : null}
            </View>
          ))
        ) : service.plan.length > 0 ? (
          <PlanWindows windows={service.plan} />
        ) : service.planLast ? (
          <>
            <Text size="footnote" tone="ink-2">
              {t("accounts.limits.readAt", { time: backAt(service.planLast.readAt) })}
            </Text>
            <PlanWindows windows={service.planLast.windows} />
          </>
        ) : service.restingUntil || service.expiredSignIn ? null : (
          <Text size="footnote" tone="ink-2">
            {t("accounts.service.planNone", { name: service.name })}
          </Text>
        )}
        {service.restingModels.map((row) => (
          <Text key={row.model} size="footnote" tone="ink-2">
            {t("accounts.plan.restingModel", {
              model: prettyModel(row.model),
              time: backAt(row.until),
            })}
          </Text>
        ))}
      </View>
    </ListGroup>
  );
}

/** What the service cost every Bot over the last 30 days, from the company's usage. */
function UsageSection({ service, onPage }: { service: string; onPage: (path: Path) => void }) {
  const { t } = useTranslation();
  const usage = useServiceUsage(service);
  if (usage.failed) return null;
  if (usage.pending) return <ListSkeleton rows={1} />;
  return (
    <ListGroup title={t("accounts.service.usageTitle")}>
      {usage.cells ? (
        <View className="flex-row flex-wrap gap-x-6 gap-y-3 px-4 py-3">
          {usage.cells.map((cell) => (
            <View key={cell.label} accessible className="gap-0.5">
              <Text size="caption" tone="ink-2">
                {cell.label}
              </Text>
              <Text size="subhead" strong className="tabular-nums">
                {cell.value}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Row title={t("accounts.service.usageNone")} />
      )}
      <Row
        testID="service-usage"
        title={t("accounts.service.usageAll")}
        opens
        onPress={() => onPage("/company/usage")}
      />
    </ListGroup>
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
  const keys = useCredentials(useModelHome(), service, credentials);
  const { confirming, setConfirming } = keys;
  // An expired sign-in opens on the way to sign in again, since that is why the owner came.
  const [adding, setAdding] = useState<"key" | "account" | null>(
    canChange && service.expiredSignIn && (signIn || terminal) ? "account" : null,
  );

  return (
    <>
      <ListGroup
        title={t("accounts.service.credentialsTitle")}
        footer={
          credentials.length > 0
            ? t("accounts.service.credentialsFooter", { name: service.name })
            : undefined
        }
      >
        {credentials.length === 0 ? (
          <Row title={t("accounts.service.credentialsNone")} />
        ) : (
          credentials.map((credential) => (
            <Row
              key={credential.id}
              leading={<Tile icon={credential.kind === "account" ? UserRound : KeyRound} />}
              title={keys.titleOf(credential)}
              subtitle={keys.lineOf(credential)}
              subtitleTone={credential.state === "ok" ? "ink-2" : "warning"}
              trailing={
                canChange ? (
                  <Button
                    testID={`remove-credential-${credential.id}`}
                    size="sm"
                    disabled={keys.removing}
                    accessibilityLabel={`${t("accounts.service.removeCredential")} ${keys.titleOf(credential)}`}
                    onPress={() => setConfirming(credential)}
                  >
                    {t("accounts.service.removeCredential")}
                  </Button>
                ) : undefined
              }
            />
          ))
        )}
        {canChange && keyOption ? (
          <Row
            testID="service-add-key"
            leading={<Tile icon={Plus} />}
            title={t("accounts.service.addKey")}
            onPress={() => setAdding(adding === "key" ? null : "key")}
          />
        ) : null}
        {canChange && (signIn || terminal) ? (
          <Row
            testID="service-sign-in"
            leading={<Tile icon={UserRound} />}
            title={
              service.expiredSignIn
                ? t("accounts.expired.action")
                : t("accounts.service.signInAgain")
            }
            onPress={() => setAdding(adding === "account" ? null : "account")}
          />
        ) : null}
      </ListGroup>

      {adding === "key" && keyOption ? (
        <Panel>
          <Text size="footnote" tone="ink-2">
            {t("accounts.service.addKeyHint")}
          </Text>
          <KeyPanel
            ways={[keyOption]}
            onConnected={(_name, verified) => {
              setAdding(null);
              keys.keyAdded(verified);
            }}
          />
        </Panel>
      ) : null}
      {adding === "account" && !signIn && terminal ? <TerminalSignIns rows={[terminal]} /> : null}
      {adding === "account" && signIn ? (
        <Panel>
          {signIn.connected && !service.expiredSignIn ? (
            <Text size="footnote" tone="ink-2">
              {t("accounts.service.signInAgainHint", { name: service.name })}
            </Text>
          ) : null}
          <SignInPanel
            ways={[signIn]}
            onConnected={(name) => {
              setAdding(null);
              keys.signedIn(name);
            }}
          />
        </Panel>
      ) : null}

      <Sheet
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title={keys.confirmTitle}
      >
        <View className="gap-3 px-5 pb-2">
          <Text size="subhead" tone="ink-2">
            {keys.confirmBody}
          </Text>
          <Button
            testID="remove-credential-confirm"
            variant="danger"
            size="lg"
            busy={keys.removing}
            onPress={keys.remove}
          >
            {t("accounts.service.removeCredential")}
          </Button>
          <Button size="lg" onPress={() => setConfirming(null)}>
            {t("accounts.cancel")}
          </Button>
        </View>
      </Sheet>
    </>
  );
}

/** A form that opened under the list it adds to. */
function Panel({ children }: { children: ReactNode }) {
  return (
    <Card>
      <View className="gap-3 p-4">{children}</View>
    </Card>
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
  const { chosen, options, choose } = useKeyOrder(useModelHome(), service, order);

  if (!canChange)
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
  return (
    <View className="gap-1.5">
      <ChoiceList
        legend={t("accounts.service.orderTitle")}
        value={chosen}
        options={options}
        onChange={choose}
      />
      <Text size="footnote" tone="ink-2" className="px-1">
        {t("accounts.service.orderFooter")}
      </Text>
    </View>
  );
}

/** What every Bot on the plan does once it is used up: stop, or go on into paid extra usage. */
function OverageSection({ overage, canChange }: { overage: PlanOverage; canChange: boolean }) {
  const { t } = useTranslation();
  const { chosen, options, choose } = usePlanOverage(useModelHome(), overage);

  if (!canChange)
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
  return (
    <View className="gap-1.5">
      <ChoiceList
        legend={t("accounts.service.overageTitle")}
        value={chosen}
        options={options}
        onChange={choose}
      />
      <Text size="footnote" tone="ink-2" className="px-1">
        {t("accounts.service.overageFooter")}
      </Text>
    </View>
  );
}
