import type { AppRouterClient } from "@novogent/api/routers/index";
import type { OrgMember } from "@novogent/api/schemas/organization";
import {
  type SettingsChoices,
  settingsChoicesSchema,
  type SettingsImport,
} from "@novogent/api/schemas/transfer";
import { joinList, useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import type { RosterState } from "../react/use-roster.ts";
import { useApi } from "./api.ts";

// Moving a company to another Novogent and handing it over to other owners.

const quietly = { meta: { ownErrorState: true } } as const;

/**
 * Asks the server for a file and gives it to the person: a download on the web, the share sheet on
 * a phone. Each app makes the call itself, because a phone brings such an answer straight to storage.
 */
type GiveFile = () => Promise<unknown>;

/** The words for what an import brought in, joined in the page's language. */
function useImported() {
  const { t, i18n } = useTranslation();
  return (result: SettingsImport) => {
    const parts = [
      ...(result.policy ? [t("transfer.settings.summary.policy")] : []),
      ...(result.goals ? [t("transfer.settings.summary.goals", { count: result.goals })] : []),
      ...(result.projects
        ? [t("transfer.settings.summary.projects", { count: result.projects })]
        : []),
      ...(result.bots ? [t("transfer.settings.summary.bots", { count: result.bots })] : []),
      ...(result.budgets
        ? [t("transfer.settings.summary.budgets", { count: result.budgets })]
        : []),
    ];
    return parts.length === 0
      ? t("transfer.settings.nothing")
      : t("transfer.settings.broughtIn", { list: joinList(parts, i18n.language) });
  };
}

const IMPORT_REFUSED = {
  NOT_SETTINGS: "transfer.settings.notSettings",
  TOO_LONG: "transfer.settings.tooLong",
  HERMES_UNREACHABLE: "transfer.settings.unreachable",
  REPORTING_CYCLE: "transfer.settings.cycle",
} as const;

const isImportRefused = (code: string): code is keyof typeof IMPORT_REFUSED =>
  Object.hasOwn(IMPORT_REFUSED, code);

/**
 * The company's settings as a file: taking it away, and an owner bringing one in. A file whose Bots
 * are not known here waits in `pending` until the owner matched each to one of this company.
 * `client` sends this app's files, and `done` runs once a file is no longer needed.
 */
export function useSettingsFile<F extends File>({
  client,
  give,
  done,
}: {
  client: AppRouterClient;
  give: GiveFile;
  done?: (file: F) => void;
}) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const queryClient = useQueryClient();
  const imported = useImported();
  const [result, setResult] = useState<SettingsImport | null>(null);
  const [pending, setPending] = useState<{ file: F; choices: SettingsChoices } | null>(null);
  const exporting = useMutation({
    mutationFn: give,
    onError: () => tell({ tone: "error", text: t("transfer.settings.exportFailed") }),
  });
  const importing = useMutation({
    mutationFn: ({ file, mapping }: { file: F; mapping?: { source: string; target: string }[] }) =>
      client.transfer.importSettings({ file, mapping }),
    onSuccess: (next, { file }) => {
      setPending(null);
      setResult(next);
      done?.(file);
      tell({ text: t("transfer.settings.done") });
      void queryClient.invalidateQueries();
    },
    onError: (error, { file, mapping }) => {
      const choices = choicesOf(error);
      if (choices) return setPending({ file, choices });
      // A refused match stays open with its file for another try.
      if (!mapping) done?.(file);
      const code = error instanceof ORPCError ? error.code : null;
      tell({
        tone: "error",
        text: t(
          code && isImportRefused(code) ? IMPORT_REFUSED[code] : "transfer.settings.importFailed",
        ),
      });
    },
  });
  const drop = () => {
    if (pending) done?.(pending.file);
    setPending(null);
  };
  return {
    exporting: exporting.isPending,
    export: () => exporting.mutate(),
    importing: importing.isPending,
    /** Brings a picked file in. */
    take: (file: F) => {
      if (importing.isPending) return done?.(file);
      drop();
      setResult(null);
      importing.mutate({ file });
    },
    pending: pending?.choices ?? null,
    drop,
    match: (mapping: { source: string; target: string }[]) => {
      if (pending) importing.mutate({ file: pending.file, mapping });
    },
    result: result ? imported(result) : null,
  };
}

/** The Bots of a settings file that have to be matched by hand, as the server asked. */
function choicesOf(error: unknown): SettingsChoices | null {
  if (!(error instanceof ORPCError) || error.code !== "MAPPING_REQUIRED") return null;
  const told = settingsChoicesSchema.safeParse(error.data);
  return told.success && told.data.sources.length > 0 ? told.data : null;
}

/** Matches each Bot of a settings file to one that is here and online, each used once. */
export function useBotMapping(choices: SettingsChoices, roster: RosterState) {
  const [picked, setPicked] = useState<Record<string, string>>({});
  const allowed = new Set(choices.targets);
  const bots = roster.rows.flatMap(({ bot }) =>
    allowed.has(bot.id) && (!bot.machine || bot.machine.state === "online") ? [bot] : [],
  );
  const available = new Set(bots.map(({ id }) => id));
  const targetOf = (source: string) => {
    const target = picked[source];
    return target && available.has(target) ? target : null;
  };
  const mapping = choices.sources.flatMap(({ id }) => {
    const target = targetOf(id);
    return target ? [{ source: id, target }] : [];
  });
  const used = new Set(mapping.map(({ target }) => target));
  return {
    bots,
    targetOf,
    pick: (source: string, target: string) =>
      setPicked((current) => ({ ...current, [source]: target })),
    /** Whether another source took this Bot. */
    taken: (source: string, botId: string) => targetOf(source) !== botId && used.has(botId),
    mapping,
    ready: roster.status === "ready" && used.size === choices.sources.length,
    enough: available.size >= choices.sources.length,
  };
}

/** One Bot as a file, with everything that makes it this Bot. */
export function useBotExport(name: string, give: GiveFile) {
  const { t } = useTranslation();
  const { tell } = useApi();
  return useMutation({
    mutationFn: give,
    onError: () => tell({ tone: "error", text: t("transfer.bots.exportFailed", { name }) }),
  });
}

/** The people of the company and which of them own it. */
export function useOwners() {
  const { orpc } = useApi();
  const chart = useQuery({ ...orpc.organization.chart.queryOptions(), ...quietly });
  const people = chart.data?.members.filter((member) => member.kind === "person") ?? [];
  return { failed: chart.isError, people, owners: people.filter((person) => person.superadmin) };
}

/** Makes a person an owner, or takes that away; the last owner stays one. */
export function useOwnerSwitch(person: OrgMember) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const queryClient = useQueryClient();
  const set = useMutation({
    mutationFn: (next: boolean) => client.transfer.setOwner({ userId: person.ref, owner: next }),
    onSuccess: (_, next) => {
      tell({
        text: t(next ? "transfer.owner.made" : "transfer.owner.removed", { name: person.name }),
      });
      // Whoever stepped down is a member from now on; every screen rereads what it may do.
      void queryClient.invalidateQueries();
    },
    onError: (error) =>
      tell({
        tone: "error",
        text: t(
          error instanceof ORPCError && error.code === "LAST_OWNER"
            ? "transfer.owner.last"
            : "transfer.owner.failed",
        ),
      }),
  });
  return {
    checked: set.isPending ? set.variables : person.superadmin,
    busy: set.isPending,
    set: (next: boolean) => set.mutate(next),
  };
}

/**
 * The routines somebody who is no owner any more can still start, because they know the webhook's
 * secret. Each opens its routine, where a new secret ends that and takes the row away.
 */
export function useWebhooksLeft() {
  const { orpc } = useApi();
  // A new secret and an undone change of owners are made on other pages.
  const left = useQuery({
    ...orpc.transfer.webhooksLeft.queryOptions(),
    refetchOnMount: "always",
    ...quietly,
  });
  const routines = useQuery({
    ...orpc.routines.all.queryOptions(),
    enabled: Boolean(left.data?.length),
    ...quietly,
  });
  return {
    failed: left.isError,
    retry: () => void left.refetch(),
    rows: (left.data ?? []).map(({ botId, routineId }) => ({
      botId,
      routineId,
      name:
        routines.data?.routines.find((each) => each.botId === botId && each.id === routineId)
          ?.name ?? routineId,
    })),
  };
}
