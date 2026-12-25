import type {
  AccountsOverview,
  Backups,
  Credential,
  HelperTask,
  KeyOption,
  KeyOrder,
  ModelChoice,
  PlanOverage,
  Service,
} from "@novogent/api/schemas/accounts";
import type { ModelWarning } from "@novogent/api/schemas/models";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { pinKey, prettyModel, samePick } from "../index.ts";
import { useBackAt } from "./accounts-plan.ts";
import { useApi } from "./api.ts";
import { useNumbers } from "./settings-numbers.ts";
import { useFormat } from "./settings.ts";

/**
 * The computer whose model accounts a screen shows, and the notices its work may raise: a client
 * drops those of a computer the person has left.
 */
export interface ModelScope {
  home: string;
  toast: {
    success: (message: string, options?: { description?: string | undefined }) => void;
    error: (message: string) => void;
  };
}

/** A refusal the server meant (signed out, Hermes says no) is final; only failures retry. */
const retryTransient = (count: number, error: Error) =>
  !(error instanceof ORPCError && error.status < 500) && count < 2;

export function useAccountsOverview(home: string) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.accounts.overview.queryOptions({ input: { home } }),
    retry: retryTransient,
    meta: { ownErrorState: true },
  });
}

export function useHelperModels(home: string) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.accounts.helpers.queryOptions({ input: { home } }),
    retry: retryTransient,
  });
}

export function useServiceDetail(home: string, service: string | undefined) {
  const { orpc } = useApi();
  const { data, isPending, isError, refetch } = useQuery({
    ...orpc.accounts.service.queryOptions({ input: { home, service: service ?? "" } }),
    enabled: service !== undefined,
    retry: retryTransient,
    meta: { ownErrorState: true },
  });
  return { data, isPending, isError, refetch: () => void refetch() };
}

/** The ways to connect another service, read while `open`. */
export function useConnectWays(home: string, open = true) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.accounts.ways.queryOptions({ input: { home } }),
    enabled: open,
    meta: { ownErrorState: true },
  });
}

/** Reads the accounts of a computer again, and the Bots that think with them. */
function useAccountsRefresh(home: string) {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: orpc.accounts.key({ input: { home } }) });
    await queryClient.invalidateQueries({ queryKey: orpc.bots.key() });
  };
}

/** After a service was connected: reads the accounts again and says which one it is. */
export function useServiceConnected({ home, toast }: ModelScope, onDone: () => void) {
  const { t } = useTranslation();
  const refresh = useAccountsRefresh(home);
  return (name: string, unverified = false) => {
    void refresh();
    onDone();
    toast.success(name ? t("accounts.connectedName", { name }) : t("accounts.connected"), {
      description: unverified ? t("accounts.key.unverified") : undefined,
    });
  };
}

/**
 * The person's own API key for a service, on its way to Hermes. It lives in the field and the one
 * request that sends it, and is dropped once Hermes has it.
 */
export function useServiceKey(
  home: string,
  ways: readonly KeyOption[],
  onConnected: (name: string, verified: boolean) => void,
) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const [key, setKey] = useState(ways[0]?.key ?? "");
  const [value, setValue] = useState("");
  const way = ways.find((each) => each.key === key);
  const save = useMutation(
    orpc.accounts.addKey.mutationOptions({
      gcTime: 0,
      onSuccess: (result) => {
        setValue("");
        onConnected(way?.name ?? "", result.verified);
      },
    }),
  );
  const code = save.error instanceof ORPCError ? save.error.code : null;
  return {
    key,
    choose: (next: string) => {
      setKey(next);
      save.reset();
    },
    way,
    value,
    setValue,
    refusal: save.error
      ? code === "KEY_REJECTED"
        ? t("accounts.key.rejected")
        : code === "KEY_UNKNOWN"
          ? t("accounts.key.unknown")
          : t("accounts.failed")
      : null,
    busy: save.isPending,
    submitLabel: save.isPending
      ? t("accounts.key.checking")
      : way?.connected
        ? t("accounts.service.addKey")
        : t("accounts.key.connect"),
    submit: () => {
      if (value.trim() && way) save.mutate({ home, service: way.service, value: value.trim() });
    },
  };
}

/** Looks again whether a sign-in made in the server's terminal is there. */
export function useAccountsRecheck(home: string) {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const [checking, setChecking] = useState(false);
  return {
    checking,
    check: () => {
      setChecking(true);
      void queryClient
        .invalidateQueries({ queryKey: orpc.accounts.key({ input: { home } }) })
        .finally(() => setChecking(false));
    },
  };
}

/** What a sign-in that did not finish says, and the button that starts another. */
export function useSignInFailure() {
  const { t } = useTranslation();
  return (
    flow: { status: "expired" } | { status: "failed"; reason: string },
    name: string,
  ): { title: string; body: string; retry: string } =>
    flow.status === "expired"
      ? {
          title: t("accounts.signIn.expiredTitle"),
          body: t("accounts.signIn.expiredBody"),
          retry: t("accounts.signIn.newCode"),
        }
      : flow.reason === "declined"
        ? {
            title: t("accounts.signIn.declinedTitle"),
            body: t("accounts.signIn.declinedBody", { name }),
            retry: t("accounts.signIn.retry"),
          }
        : flow.reason === "disabled"
          ? {
              title: t("accounts.signIn.disabledTitle"),
              body: t("accounts.signIn.disabledBody"),
              retry: t("accounts.signIn.retry"),
            }
          : {
              title: t("accounts.signIn.failedTitle", { name }),
              body: t("accounts.signIn.failedBody", { name }),
              retry: t("accounts.signIn.retry"),
            };
}

/**
 * Picking a model for the main Bot, for one helper job (`task`), or for a caller that saves the
 * choice itself (`onPick`). Hermes may ask about a model before it takes it: `asking`.
 */
export function useModelPick({
  scope: { home, toast },
  botId,
  current,
  task,
  onPick,
  picking = false,
  onDone,
}: {
  scope: ModelScope;
  botId: string;
  current: ModelChoice | null;
  task?: HelperTask | undefined;
  onPick?: ((choice: ModelChoice) => void) | undefined;
  /** The caller is saving the choice `onPick` got. */
  picking?: boolean | undefined;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const refresh = useAccountsRefresh(home);
  const [asking, setAsking] = useState<{ choice: ModelChoice; warnings: ModelWarning[] } | null>(
    null,
  );
  const [picked, setPicked] = useState<ModelChoice | null>(null);
  const onError = () => toast.error(t("accounts.saveFailed"));
  const save = useMutation(
    orpc.accounts.setDefault.mutationOptions({
      onSuccess: async (result, input) => {
        if (result.outcome === "confirm") {
          const choice = { service: input.service, model: input.model };
          setAsking({ choice, warnings: result.warnings });
          return;
        }
        await refresh();
        await queryClient.invalidateQueries({
          queryKey: orpc.models.options.key({ input: { botId } }),
        });
        toast.success(t("accounts.saved", { model: prettyModel(input.model) }));
        onDone();
      },
      onError,
    }),
  );
  const helper = useMutation(
    orpc.accounts.setHelper.mutationOptions({
      onSuccess: async (result, input) => {
        if (result.outcome === "confirm" && input.choice) {
          setAsking({ choice: input.choice, warnings: result.warnings });
          return;
        }
        await queryClient.invalidateQueries({
          queryKey: orpc.accounts.helpers.key({ input: { home } }),
        });
        toast.success(t("accounts.helpers.saved"));
        onDone();
      },
      onError,
    }),
  );
  const send = (choice: ModelChoice, confirmed: boolean) =>
    task
      ? helper.mutate({ home, task, choice, confirmed })
      : save.mutate({ home, ...choice, confirmed });
  const pick = (choice: ModelChoice) => {
    if (onPick) {
      setPicked(choice);
      onPick(choice);
    } else if (samePick(current, choice)) {
      onDone();
    } else {
      setAsking(null);
      send(choice, false);
    }
  };
  /** The model being saved, or "lead" while Automatic saves. */
  const savingChoice = onPick
    ? picking
      ? picked
      : null
    : task
      ? helper.isPending
        ? helper.variables.choice
        : null
      : save.isPending
        ? save.variables
        : null;
  const saving = savingChoice
    ? pinKey(savingChoice)
    : !onPick && task && helper.isPending
      ? "lead"
      : null;
  return {
    asking,
    confirm: () => asking && send(asking.choice, true),
    confirming: save.isPending || helper.isPending,
    saving,
    pick,
    /** "Automatic", the first choice of a helper job. */
    lead: task
      ? {
          label: t("accounts.helpers.auto"),
          hint: t("accounts.helpers.autoHint"),
          selected: current === null,
          busy: saving === "lead",
          onPick: () => (current === null ? onDone() : helper.mutate({ home, task, choice: null })),
        }
      : undefined,
  };
}

/** How a service reads in the list: how it connects, or that its sign-in expired, and its state. */
export function useServiceWords() {
  const { t } = useTranslation();
  const backAt = useBackAt();
  const format = useFormat();
  const connects = (service: Service): string => {
    if (service.signInEnds)
      return t("accounts.expired.until", { date: format.day(service.signInEnds) });
    switch (service.kind) {
      case "key":
        return service.keyEnding
          ? t("accounts.detail.keyEnding", { ending: service.keyEnding })
          : t("accounts.detail.key");
      case "server":
        return service.host ?? t("accounts.detail.models", { count: service.models.length });
      case "account":
        return t("accounts.detail.account");
      case "local":
        return t("accounts.detail.local");
      case "other":
        return t("accounts.detail.other");
    }
  };
  return {
    // Its plan stands in the limits above the list, so the line under the name says how it connects.
    line: (service: Service): string =>
      service.expiredSignIn
        ? service.expiredSignIn.account
          ? t("accounts.expired.row", { account: service.expiredSignIn.account })
          : t("accounts.expired.rowAnonymous")
        : connects(service),
    /** Waiting for a sign-in again, at its limit until when, in use, or ready. */
    state: (service: Service): { tone: "warning" | "success"; words: string } =>
      service.expiredSignIn
        ? { tone: "warning", words: t("accounts.expired.action") }
        : service.restingUntil
          ? {
              tone: "warning",
              words: t("accounts.hero.stateResting", { time: backAt(service.restingUntil) }),
            }
          : {
              tone: "success",
              words: service.current ? t("accounts.current") : t("accounts.hero.stateReady"),
            },
  };
}

/** What the card of the default model says: the model, its service, and an expired sign-in. */
export function useDefaultModel(overview: AccountsOverview, mainName: string) {
  const { t } = useTranslation();
  const backAt = useBackAt();
  const chosen = overview.defaultModel;
  const service = overview.services.find((each) => each.id === chosen?.service);
  const expired = service?.expiredSignIn ? service : null;
  const resting = overview.services.find((each) => each.restingUntil !== null);
  return {
    model: chosen ? prettyModel(chosen.model) : t("accounts.defaultNone"),
    service,
    via: service ? t("accounts.hero.via", { service: service.name }) : null,
    expired,
    expiredWords: expired
      ? t("accounts.expired.card", { service: expired.name, name: mainName })
      : null,
    /** The service at its limit, named under the count of services. */
    resting: resting?.restingUntil
      ? t("accounts.hero.resting", { name: resting.name, time: backAt(resting.restingUntil) })
      : null,
  };
}

/** The models every Bot switches to, in order, and the changes to them. */
export function useBackupModels(
  { home, toast }: ModelScope,
  backups: Backups,
  services: readonly Service[],
  defaultModel: ModelChoice | null,
  onSaved: () => void,
) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const models = backups.models;
  const save = useMutation(
    orpc.accounts.setBackups.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.accounts.overview.key({ input: { home } }),
        });
        onSaved();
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
  return {
    busy: save.isPending,
    exclude: defaultModel ? [...models, defaultModel] : models,
    waits: save.isPending ? save.variables.waitOutShortLimits : backups.waitOutShortLimits,
    lineOf: (row: Backups["models"][number]) =>
      row.ready
        ? services.find((each) => each.id === row.service)?.name
        : t("accounts.backups.notReady"),
    add: (choice: ModelChoice) => write([...models, choice]),
    move: (from: number, to: number) => {
      const next = [...models];
      const [row] = next.splice(from, 1);
      if (row) next.splice(to, 0, row);
      write(next);
    },
    remove: (index: number) => write(models.filter((_, each) => each !== index)),
    setWaits: (waits: boolean) => write(models, waits),
  };
}

/** Takes a service away from Hermes, `shown` naming it in the notices. */
export function useDisconnect(
  { home, toast }: ModelScope,
  shown: Service | null,
  onDone: () => void,
) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const refresh = useAccountsRefresh(home);
  const disconnect = useMutation(
    orpc.accounts.disconnect.mutationOptions({
      onSuccess: async (_result, input) => {
        await refresh();
        toast.success(t("accounts.disconnected", { name: shown?.name ?? input.service }));
        onDone();
      },
      onError: () => toast.error(t("accounts.disconnectFailed", { name: shown?.name ?? "" })),
    }),
  );
  return {
    busy: disconnect.isPending,
    run: () => shown && disconnect.mutate({ home, service: shown.id }),
  };
}

/** Whether Bots draw pictures, the switch and the line that says where it stands. */
export function usePicturesSwitch(
  { home, toast }: ModelScope,
  { on, via }: { on: boolean; via: string | null },
) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const queryClient = useQueryClient();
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
  return {
    busy: set.isPending,
    checked: set.isPending ? set.variables.on : on,
    line: set.isPending
      ? set.variables.on
        ? t("accounts.picturesOn")
        : t("accounts.picturesOff")
      : ready && on
        ? t("accounts.picturesReady")
        : via
          ? t("accounts.picturesVia", { service: via })
          : undefined,
    set: (next: boolean) => {
      setReady(false);
      set.mutate({ home, on: next });
    },
  };
}

/** A service's keys and accounts: how each is named, and taking one away. */
export function useCredentials(
  scope: ModelScope,
  service: Service,
  credentials: readonly Credential[],
) {
  const { home, toast } = scope;
  const { t } = useTranslation();
  const { orpc } = useApi();
  const refresh = useAccountsRefresh(home);
  const [confirming, setConfirming] = useState<Credential | null>(null);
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
  const accounts = credentials.filter((each) => each.kind === "account");
  return {
    confirming,
    setConfirming,
    removing: remove.isPending,
    remove: () => confirming && remove.mutate({ home, service: service.id, id: confirming.id }),
    titleOf: (credential: Credential) =>
      credential.kind === "account"
        ? accounts.length > 1
          ? t("accounts.service.accountName", { n: accounts.indexOf(credential) + 1 })
          : t("accounts.service.account")
        : credential.ending
          ? t("accounts.detail.keyEnding", { ending: credential.ending })
          : t("accounts.detail.key"),
    lineOf: (credential: Credential) => {
      const state = t(`accounts.service.credentialState.${credential.state}`);
      return credential.uses > 0
        ? `${state} · ${t("accounts.service.uses", { count: credential.uses })}`
        : state;
    },
    confirmTitle: confirming
      ? t("accounts.service.removeTitle", {
          what:
            confirming.kind === "account"
              ? t("accounts.service.removeWhatAccount")
              : t("accounts.service.removeWhatKey"),
        })
      : "",
    confirmBody:
      credentials.length === 1
        ? t("accounts.service.removeBodyLast", { name: service.name })
        : t("accounts.service.removeBody", { name: service.name }),
    keyAdded: (verified: boolean) => {
      void refresh();
      toast.success(t("accounts.service.keyAdded"), {
        description: verified ? undefined : t("accounts.key.unverified"),
      });
    },
    signedIn: (name: string) => {
      void refresh();
      toast.success(t("accounts.connectedName", { name }));
    },
  };
}

const ORDERS: readonly KeyOrder[] = ["inOrder", "takeTurns", "leastUsed", "random"];
const OVERAGES: readonly PlanOverage[] = ["stop", "keepGoing"];

/** How the keys and accounts of a service take turns. */
export function useKeyOrder({ home, toast }: ModelScope, service: string, order: KeyOrder) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const queryClient = useQueryClient();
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
  return {
    chosen,
    options: ORDERS.map((value) => ({
      value,
      label: t(`accounts.service.order.${value}`),
      hint: t(`accounts.service.order.${value}Hint`),
    })),
    choose: (next: KeyOrder) => {
      setChosen(next);
      save.mutate({ home, service, order: next });
    },
  };
}

/** What every Bot on the plan does once it is used up: stop, or go on into paid extra usage. */
export function usePlanOverage({ home, toast }: ModelScope, overage: PlanOverage) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const queryClient = useQueryClient();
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
  return {
    chosen,
    options: OVERAGES.map((value) => ({
      value,
      label: t(`accounts.service.overage.${value}`),
      hint: t(`accounts.service.overage.${value}Hint`),
    })),
    choose: (next: PlanOverage) => {
      setChosen(next);
      save.mutate({ home, overage: next });
    },
  };
}

/** The usage window a service's sheet sums: the company usage page's middle choice. */
const USAGE_DAYS = 30;

/** What a service cost every Bot over the last 30 days; `line` is null when nobody used it. */
export function useServiceUsage(service: string) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const numbers = useNumbers();
  const usage = useQuery({
    ...orpc.budget.usage.queryOptions({ input: { days: USAGE_DAYS } }),
    meta: { ownErrorState: true },
  });
  const line = usage.data?.byService.find((row) => row.service === service);
  const tokens = line ? line.tokens.input + line.tokens.output : 0;
  return {
    failed: usage.isError,
    pending: usage.isPending,
    cells:
      !line || (line.calls === 0 && tokens === 0)
        ? null
        : [
            {
              label: t("accounts.service.usageCost"),
              value:
                line.cost === 0 && line.calls > 0
                  ? t("accounts.service.usageIncluded")
                  : numbers.cost(line.cost),
            },
            { label: t("accounts.service.usageCalls"), value: numbers.count(line.calls) },
            { label: t("accounts.service.usageTokens"), value: numbers.count(tokens) },
          ],
  };
}
