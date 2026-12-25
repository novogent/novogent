import type {
  AppAskState,
  AppAudienceState,
  AppSummary,
  OpenApp,
} from "@novogent/api/schemas/apps";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { centsFrom, dollarsText, rosterWords } from "../index.ts";
import { useApi } from "./api.ts";
import type { NameOfBot } from "./decisions.ts";
import { useFileTime } from "./files.ts";

/** How long an opened address is used again; the server signs it for at least 12 hours. */
const OPEN_FOR_MS = 60 * 60 * 1000;

/** The company's apps the person may open or manage. */
export function useCompanyApps() {
  const { orpc } = useApi();
  return useQuery({ ...orpc.apps.list.queryOptions(), meta: { ownErrorState: true } });
}

/**
 * Opens an app for the frame that draws it: its newest version, or the `earlier` one named. The
 * answer belongs to `session`, the sign-in it was asked with, and nothing is asked without one.
 * While the page holds words the person typed and did not save (`typed`), it stays past a publish:
 * `newer` says that a version waits, and `openNewer` lets the words go.
 */
export function useOpenedApp(
  app: Pick<AppSummary, "name" | "version">,
  earlier: string | null,
  session: string | undefined,
) {
  const { client, orpc } = useApi();
  const version = earlier ?? app.version;
  const input = { name: app.name, version: earlier ?? undefined };
  const open = useQuery({
    queryKey: [...orpc.apps.open.queryKey({ input }), version, session],
    queryFn: () => client.apps.open(input),
    enabled: session !== undefined,
    staleTime: OPEN_FOR_MS,
    meta: { ownErrorState: true },
  });
  const fresh = session !== undefined && open.data?.version === version ? open.data : null;
  const [held, setHeld] = useState<{ name: string; session: string; opened: OpenApp } | null>(null);
  const kept =
    earlier === null && held?.name === app.name && held.session === session ? held.opened : null;
  const opened = kept ?? fresh;
  return {
    opened,
    newer: kept !== null && kept.version !== version,
    openNewer: () => setHeld(null),
    typed: (unsaved: boolean) =>
      setHeld(
        unsaved && opened && !opened.earlier && session !== undefined
          ? { name: app.name, session, opened }
          : null,
      ),
    failed: kept === null && open.isError,
    asking: kept === null && open.isFetching,
    again: () => void open.refetch(),
  };
}

/**
 * Which version of an app a screen shows: its newest one, which follows each publish, until the
 * person picks an earlier one to look at. Another app starts at its newest.
 */
export function useShownVersion(app: Pick<AppSummary, "name" | "version"> | undefined) {
  const [picked, setPicked] = useState<{ app: string; version: string } | null>(null);
  const earlier =
    app && picked?.app === app.name && picked.version !== app.version ? picked.version : null;
  return {
    earlier,
    show: (version: string | null) =>
      setPicked(app && version !== null ? { app: app.name, version } : null),
  };
}

/** Who published a version, in words. */
export function useAppMaker(botName: NameOfBot): (by: AppSummary["by"]) => string {
  const { t } = useTranslation();
  return (by) =>
    by.kind === "bot" && by.id
      ? botName(by.id)
      : by.kind === "person" && by.name
        ? by.name
        : t("apps.someone");
}

/** An app's published versions, the newest first; undefined until they are read. */
export function useAppHistory(name: string, readable = true) {
  const { orpc } = useApi();
  const history = useQuery({
    ...orpc.apps.history.queryOptions({ input: { name } }),
    enabled: readable,
    meta: { ownErrorState: true },
  });
  return history.data?.filter((version) => !version.removed).toReversed();
}

/** The versions to pick from, each by when and by whom it was published; none below two. */
export function useAppVersions(app: AppSummary, botName: NameOfBot) {
  const { t } = useTranslation();
  // With the hour: several versions of one day are common.
  const time = useFileTime();
  const versions = useAppHistory(app.name) ?? [];
  if (versions.length < 2) return [];
  return versions.map(({ id, at, by }) => {
    const when = time(at, true);
    return {
      id,
      label: id === app.version ? t("apps.version.newest", { when }) : when,
      by: by.kind === "bot" && by.id ? botName(by.id) : (by.name ?? t("apps.someone")),
    };
  });
}

/** Puts an earlier version of an app back as its newest. */
export function useRestoreApp(app: AppSummary, onRestored: () => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (version: string) => client.apps.restore({ name: app.name, version }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: orpc.apps.key() });
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      onRestored();
      tell({ text: t("apps.version.restored", { app: app.title }) });
    },
    onError: () => tell({ tone: "error", text: t("apps.version.restoreFailed") }),
  });
}

/**
 * A publish while a person has the app open, by its Bot or anyone else: the version it replaced, and
 * the way back to it. Going back is not offered as a change of its own. Null when nothing changed.
 */
export function useAppChange(
  app: AppSummary,
): { undo: () => void; undoing: boolean; close: () => void } | null {
  const { name, version } = app;
  const last = useRef({ name, version });
  const going = useRef(false);
  const [before, setBefore] = useState<{ name: string; version: string } | null>(null);
  useEffect(() => {
    const was = last.current;
    if (was.name === name && was.version === version) return;
    last.current = { name, version };
    setBefore(was.name === name && !going.current ? was : null);
    going.current = false;
  }, [name, version]);
  const restore = useRestoreApp(app, () => setBefore(null));
  if (!before || before.name !== name || !app.access.publishes) return null;
  return {
    undoing: restore.isPending,
    undo: () => {
      going.current = true;
      restore.mutate(before.version, {
        onError: () => {
          going.current = false;
        },
      });
    },
    close: () => setBefore(null),
  };
}

/** Removes an app at once; the change log brings it back. */
export function useRemoveApp(onRemoved: () => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (app: AppSummary) => client.apps.remove({ name: app.name }),
    onSuccess: (next, app) => {
      queryClient.setQueryData(orpc.apps.list.queryKey(), next);
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      tell({ text: t("apps.removed", { app: app.title }) });
      onRemoved();
    },
    onError: () => tell({ tone: "error", text: t("apps.removeFailed") }),
  });
}

/** What went wrong in an app while people used its version, the latest first. */
export function useAppProblems(app: AppSummary) {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const used = useQuery({
    ...orpc.apps.problems.queryOptions({ input: { name: app.name } }),
    meta: { ownErrorState: true },
  });
  const words = rosterWords((key, values) => t(key, values ?? {}), i18n.language);
  return {
    isPending: used.isPending,
    /** Reading them failed, so none in `seen` does not mean there were none. */
    failed: used.isError && !used.data,
    retry: () => void used.refetch(),
    seen: (used.data ?? []).map((problem) => ({
      key: `${problem.kind}:${problem.message}`,
      message: problem.message,
      line: t(problem.kind === "call" ? "apps.problems.call" : "apps.problems.error", {
        count: problem.count,
        when: words.time(problem.lastAt, Date.now()),
      }),
    })),
  };
}

/** A collection as the facts name it, with who sees its records where that is not everyone. */
export function useCollectionName() {
  const { t } = useTranslation();
  return ({ name, access }: AppSummary["collections"][number]) =>
    access === "shared" ? name : `${name} · ${t(`apps.facts.access.${access}`)}`;
}

/** Who the app is open to, in a line, as the person `me` reads it. */
export function useAudienceWords(me: string | undefined) {
  const { t } = useTranslation();
  return ({ everyone, people, person }: AppSummary["access"]) => {
    if (everyone) return t("apps.sharing.everyone");
    if (!person)
      return people ? t("apps.sharing.people", { count: people }) : t("apps.sharing.nobody");
    const mine = person.id === me;
    if (people)
      return mine
        ? t("apps.sharing.youAnd", { count: people })
        : t("apps.sharing.personAnd", { name: person.name, count: people });
    return mine ? t("apps.sharing.onlyYou") : t("apps.sharing.onlyPerson", { name: person.name });
  };
}

/** From this many people on, the choice of who opens an app has a search. */
const SEARCH_FROM = 9;

type Choice = { everyone: boolean; people: string[] };

const choiceOf = (state: AppAudienceState): Choice => ({
  everyone: state.everyone,
  people: state.people.map(({ id }) => id),
});

/** Who opens an app, to change: everyone or chosen people. Each change saves at once. */
export function useAppAudience(app: AppSummary, open: boolean) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const input = { name: app.name };
  const key = orpc.apps.audience.queryKey({ input });
  const audience = useQuery({
    ...orpc.apps.audience.queryOptions({ input }),
    enabled: open,
    meta: { ownErrorState: true },
  });
  const [query, setQuery] = useState("");
  const save = useMutation({
    mutationFn: ({ seen, next }: { seen: Choice; next: Choice }) =>
      client.apps.setAudience({ ...input, seen, next }),
    onSuccess: (state) => {
      queryClient.setQueryData(key, state);
      void queryClient.invalidateQueries({ queryKey: orpc.apps.list.key() });
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
    },
    onError: (error) => {
      const conflict = error instanceof ORPCError && error.code === "CONFLICT";
      tell({
        tone: "error",
        text: t(conflict ? "apps.sharing.changedMeanwhile" : "apps.sharing.saveFailed"),
      });
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
  const state = audience.data;
  const seen = state ? choiceOf(state) : null;
  const shown = save.isPending ? save.variables.next : seen;
  const change = (next: Choice) => {
    if (seen && !save.isPending) save.mutate({ seen, next });
  };
  const typed = query.trim().toLocaleLowerCase();
  const choices = state?.choices ?? [];
  return {
    failed: audience.isError,
    again: () => void audience.refetch(),
    /** Whose app it is, which nobody takes from it. */
    person: state?.person ?? null,
    /** The choice on the screen, with one on its way; null until it is read. */
    shown,
    busy: save.isPending,
    alone: choices.length === 0,
    searches: choices.length >= SEARCH_FROM,
    query,
    setQuery,
    found: choices.filter(({ name }) => name.toLocaleLowerCase().includes(typed)),
    setEveryone: (everyone: boolean) => shown && change({ ...shown, everyone }),
    setPerson: (id: string, on: boolean) =>
      shown &&
      change({
        everyone: false,
        people: on ? [...shown.people, id] : shown.people.filter((each) => each !== id),
      }),
  };
}

/** What an app's page spent on a model today and its daily limits, and whether the reader sets them. */
export function useAppAsking(name: string) {
  const { orpc } = useApi();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const state = useQuery(orpc.apps.asking.queryOptions({ input: { name } }));
  return { state: state.data, owner: access.data?.superadmin === true };
}

/** The daily limits of an app being written; `save` waits until both are amounts. */
export function useAskLimitsForm(name: string, state: AppAskState, onSaved: () => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [person, setPerson] = useState(dollarsText(state.personCents));
  const [all, setAll] = useState(dollarsText(state.appCents));
  const personCents = centsFrom(person);
  const appCents = centsFrom(all);
  const write = useMutation({
    mutationFn: (next: { personCents: number; appCents: number }) =>
      client.apps.setAskLimits({ name, ...next }),
    onSuccess: (next) => {
      queryClient.setQueryData(orpc.apps.asking.queryKey({ input: { name } }), next);
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      onSaved();
    },
    onError: () => tell({ tone: "error", text: t("apps.asking.saveFailed") }),
  });
  const ok = personCents !== null && appCents !== null;
  return {
    fields: [
      { name: "person", value: person, set: setPerson, wrong: personCents === null },
      { name: "app", value: all, set: setAll, wrong: appCents === null },
    ] as const,
    ok,
    busy: write.isPending,
    save: () => {
      if (ok && !write.isPending) write.mutate({ personCents, appCents });
    },
  };
}
