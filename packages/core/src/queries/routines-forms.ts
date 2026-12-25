import type {
  CreateRoutineInput,
  HookRule,
  HookSigner,
  Preset,
  Routine,
  RoutineHook,
  RoutineResult,
  UpdateRoutineInput,
} from "@novogent/api/schemas/routines";
import {
  HOOK_RULES_MAX,
  HOOK_VALUES_MAX,
  hookRuleSchema,
  RUNS_PER_HOUR_MAX,
  sampleOf,
} from "@novogent/api/schemas/routines";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import {
  checkInput,
  createInput,
  describeStart,
  describeWhen,
  eitherOf,
  draftClock,
  draftProblem,
  draftWhen,
  editDraft,
  gallery,
  GALLERY,
  type GalleryKey,
  nameFromInstruction,
  ownDraft,
  presetDraft,
  presetNameSource,
  type RoutineDraft,
  startFields,
  startValues,
  updateInput,
  WHEN_KINDS,
  type WhenKind,
  type Wording,
} from "../index.ts";
import { useApi } from "./api.ts";
import { useCompanyZone } from "./clock.ts";
import { useCallWords } from "./routine-calls.ts";
import { useFailureText, useRoutineWords } from "./routines.ts";

// After Run now the runs are read every few seconds for this long, so the new run shows up.
const FAST_AFTER_RUN_MS = 90_000;
const CHOICES_STALE_MS = 60_000;

/** What a Bot's routines can be made of and sent to, read once a form opens. */
function useRoutineChoices(botId: string, open: boolean) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.routines.choices.queryOptions({ input: { botId } }),
    enabled: open,
    staleTime: CHOICES_STALE_MS,
    meta: { ownErrorState: true },
  });
}

/**
 * The name of the group a routine posts into; null for one the person does not take part in, whose
 * name they do not get, and undefined until that was read.
 */
export function useRoutineGroup({ botId, group }: Pick<Routine, "botId" | "group">) {
  const choices = useRoutineChoices(botId, group !== undefined);
  if (!group || !choices.data) return choices.isError ? null : undefined;
  return choices.data.groups.find(({ id }) => id === group.id)?.name ?? null;
}

/** Whether the person is the superadmin, who alone sets what runs on the server itself. */
function useSuperadmin(): boolean {
  const { orpc } = useApi();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  return access.data?.superadmin === true;
}

/** What starts the draft besides its time, in a sentence; null for its time alone. */
const startWords = ({ starts }: RoutineDraft, { say, locale }: Wording): string | null => {
  const fields = starts && startFields(starts);
  return fields ? describeStart(fields, say, (items) => eitherOf(items, locale)) : null;
};

/**
 * What a routine's own page does with it: run it now, change how its results arrive and delete it,
 * each told as a notice. `fast` says that a run was just started, so its runs are read more often.
 */
export function useRoutineActions(
  routine: Routine,
  botName: string,
  leave: {
    /** Opens the list of every run. */
    toRuns: () => void;
    /** Opens the Bot's chat, where the result lands. */
    toChat: () => void;
    /** Runs once the routine is gone, before the lists are read again. */
    onDeleted: () => void;
  },
) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const { botId, id: routineId } = routine;
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
  const [ranAt, setRanAt] = useState<number | null>(null);
  const [fast, setFast] = useState(false);
  useEffect(() => {
    if (ranAt === null) return;
    setFast(true);
    const timer = setTimeout(() => setFast(false), FAST_AFTER_RUN_MS);
    return () => clearTimeout(timer);
  }, [ranAt]);

  const runNow = useMutation(orpc.routines.runNow.mutationOptions());
  const remove = useMutation(orpc.routines.remove.mutationOptions());
  const save = useMutation(orpc.routines.update.mutationOptions());
  const [picked, setPicked] = useState<RoutineResult | null>(null);
  const saveChecker = useMutation(orpc.routines.setReportsTo.mutationOptions());
  // Under way until the lists were read again, so what was picked never flickers back.
  const saveSetting = useMutation(orpc.routines.update.mutationOptions({ onSuccess: refresh }));
  const setting: Partial<UpdateRoutineInput> = saveSetting.isPending ? saveSetting.variables : {};
  const saved = {
    onSuccess: () => {
      tell({ tone: "success", text: t("routines.saved") });
      void refresh();
    },
    onError: (error: unknown) =>
      tell({ tone: "error", text: failureText(error, t("routines.saveFailed")) }),
  };

  /** A run was started, by a press or by a trial call of the webhook. */
  const started = () => {
    setRanAt(Date.now());
    void refresh();
    const list = routine.result === "list";
    tell({
      tone: "success",
      text: t(list ? "routines.detail.started" : "routines.detail.startedChat", { name: botName }),
      action: {
        label: t(list ? "routines.runs.title" : "routines.detail.openChat"),
        onPress: list ? leave.toRuns : leave.toChat,
      },
    });
  };

  return {
    fast,
    started,
    starting: runNow.isPending,
    start: () =>
      runNow.mutate(
        { botId, routineId },
        {
          onSuccess: started,
          onError: (error) =>
            tell({ tone: "error", text: failureText(error, t("routines.detail.runFailed")) }),
        },
      ),
    removing: remove.isPending,
    remove: () =>
      remove.mutate(
        { botId, routineId },
        {
          onSuccess: () => {
            tell({ tone: "success", text: t("routines.remove.done") });
            leave.onDeleted();
            void refresh();
          },
          onError: (error) =>
            tell({ tone: "error", text: failureText(error, t("routines.remove.failed")) }),
        },
      ),
    /** The picked way results arrive, shown while it is saved. */
    result: picked ?? routine.result,
    /** The Bot that checks every result, the picked one while it is saved; null for the Bot above. */
    reportsTo: saveChecker.isPending ? saveChecker.variables.to : routine.reportsTo,
    setReportsTo: (to: string | null) => {
      if (to !== routine.reportsTo) saveChecker.mutate({ botId, routineId, to }, saved);
    },
    /** What becomes of a time that passed while nothing ran, the picked choice while it is saved. */
    ifMissed: setting.ifMissed ?? routine.ifMissed,
    /** Whether a run waits for something to change on the board, in files or in goals. */
    onlyAfterChanges: setting.onlyAfterChanges ?? routine.onlyAfterChanges,
    /** Whether each run reads the last report. */
    remembers: setting.remembers ?? routine.remembers,
    /** The Bot's other routine whose newest result each run reads first. */
    startsFrom: setting.startsFrom === undefined ? routine.startsFrom : setting.startsFrom,
    changing: saveSetting.isPending,
    /** Saves one of the routine's own settings. */
    change: (fields: Omit<UpdateRoutineInput, "botId" | "routineId">) =>
      saveSetting.mutate(
        { botId, routineId, ...fields },
        {
          ...saved,
          onSuccess: () => tell({ tone: "success", text: t("routines.saved") }),
        },
      ),
    saving: save.isPending || saveChecker.isPending,
    setResult: (next: RoutineResult) => {
      if (next === routine.result) return;
      setPicked(next);
      save.mutate(
        { botId, routineId, result: next },
        { ...saved, onSettled: () => setPicked(null) },
      );
    },
  };
}

/** A way results arrive, by name and in a line on what it means. */
export function useResultWords(botName: string): {
  name: (value: RoutineResult) => string;
  note: (value: RoutineResult) => string;
} {
  const { t } = useTranslation();
  return {
    name: (value) =>
      value === "review"
        ? t("routines.form.result.review", { name: botName })
        : t(`routines.form.result.${value}`),
    note: (value) =>
      value === "list"
        ? t("routines.form.result.listNote")
        : t(`routines.form.result.${value}Note`, { name: botName }),
  };
}

/** Where the new-routine form stands: picking one, a ready-made one, or the person's own. */
export type NewRoutineView =
  | { page: "pick" }
  | { page: "preset"; key: GalleryKey }
  | { page: "own" };

/**
 * The form that sets up a routine for one Bot: the ready-made ones to pick from, then the picked
 * one's draft with what still stops it (`problem`) and, once it can run, when it will (`footnote`).
 */
export function useNewRoutine({
  botId,
  botName,
  open,
  onCreated,
}: {
  botId: string;
  botName: string;
  open: boolean;
  /** `tried` for one that was made turned off and runs as a trial now. */
  onCreated: (routine: Routine, tried: boolean) => void;
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const words = useRoutineWords();
  const choices = useRoutineChoices(botId, open);
  const owner = useSuperadmin();
  const company = useCompanyZone();
  const [view, setView] = useState<NewRoutineView>({ page: "pick" });
  const [draft, setDraft] = useState<RoutineDraft>(() => ownDraft(Date.now(), company));
  const [failure, setFailure] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: async ({ input, tried }: { input: CreateRoutineInput; tried: boolean }) => {
      const made = await client.routines.create(input);
      const ref = { botId, routineId: made.id };
      const check = checkInput(draft, made);
      try {
        const checked = check ? await client.routines.setCheck(check) : made;
        if (!tried) return { routine: checked, untried: null };
        const off = await client.routines.setOn({ ...ref, on: false });
        // The routine is there by now, so its page offers a trial that could not start again.
        const untried = await client.routines.startTrial(ref).then(
          () => null,
          (error: unknown) => failureText(error, t("routines.trial.startFailed")),
        );
        return { routine: off, untried };
      } catch (error) {
        // Without its check it would wake the Bot on every run, and one to be tried first must not
        // run for real, so neither is left behind.
        await client.routines.remove(ref).catch(() => undefined);
        throw error;
      }
    },
  });

  // Each opening starts at the gallery.
  useEffect(() => {
    if (open) {
      setView({ page: "pick" });
      setFailure(null);
    }
  }, [open]);

  const presets = choices.data ? gallery(choices.data.presets) : null;
  const preset: Preset | undefined =
    view.page === "preset" ? presets?.find((p) => p.key === view.key) : undefined;

  // The form a page starts from. A preset picked before Hermes's catalog arrived starts once it does.
  const [draftFor, setDraftFor] = useState<string | null>(null);
  const start = (next: NewRoutineView, found: Preset | undefined) => {
    if (next.page === "own") {
      setDraft(ownDraft(Date.now(), company));
      setDraftFor("own");
    } else if (next.page === "preset" && found) {
      setDraft(presetDraft(found, Date.now(), company, startValues(next.key, found.fields)));
      setDraftFor(next.key);
    } else setDraftFor(null);
  };
  useEffect(() => {
    if (view.page === "preset" && preset && draftFor !== view.key) start(view, preset);
  });

  const loading = view.page === "preset" && (!preset || draftFor !== view.key);
  const problem =
    view.page === "pick" || loading
      ? null
      : draftProblem(draft, { now: Date.now(), preset, needsInstruction: view.page === "own" });
  const when = draftWhen(draft);

  const save = (tried: boolean) => {
    if (problem || loading || create.isPending || view.page === "pick") return;
    const input = createInput(draft, {
      botId,
      name: nameOf(),
      ...(view.page === "preset" ? { preset: view.key } : {}),
    });
    if (!input) return;
    setFailure(null);
    create.mutate(
      { input, tried },
      {
        onSuccess: ({ routine, untried }) => {
          void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
          if (untried !== null) tell({ tone: "error", text: untried });
          else
            tell({
              tone: "success",
              text: t(tried ? "routines.trial.created" : "routines.created", { name: botName }),
            });
          onCreated(routine, tried);
        },
        onError: (error) => setFailure(failureText(error, t("routines.addFailed"))),
      },
    );
  };

  const nameOf = (): string => {
    if (view.page === "own")
      return nameFromInstruction(draft.instruction) || t("routines.newRoutine");
    if (view.page !== "preset") return "";
    const source = presetNameSource(view.key, draft.values);
    if (source.kind === "words") return source.text;
    if (source.kind === "topic")
      return t("routines.gallery.news-digest.name", { topic: source.topic });
    return t(`routines.gallery.${view.key}.title`);
  };

  return {
    view,
    pick: (next: NewRoutineView) => {
      setFailure(null);
      start(next, next.page === "preset" ? presets?.find((p) => p.key === next.key) : undefined);
      setView(next);
    },
    /** The ready-made ones to show; every one Novogent knows until Hermes's catalog arrives. */
    keys: (presets
      ? presets.map((p) => p.key)
      : choices.isError
        ? []
        : [...GALLERY]) as GalleryKey[],
    galleryFailed: choices.isError,
    preset,
    loading,
    draft,
    setDraft,
    problem,
    owner,
    channels: choices.data?.channels ?? [],
    groups: choices.data?.groups ?? [],
    review: choices.data?.review === true,
    title:
      view.page === "pick"
        ? t("routines.newRoutine")
        : view.page === "own"
          ? t("routines.gallery.own.title")
          : t(`routines.gallery.${view.key}.title`),
    failure,
    footnote:
      problem === "instruction"
        ? t("routines.form.problem.instruction", { name: botName })
        : problem === "field"
          ? t("routines.form.problem.field")
          : problem === "start"
            ? t("routines.form.problem.start")
            : when
              ? t(`routines.form.footnote.${draft.result}`, {
                  schedule:
                    startWords(draft, words.words) ??
                    describeWhen(when, words.words, draftClock(draft, words.now)),
                  name: botName,
                })
              : null,
    pending: create.isPending,
    /** Whether the routine under way is made to be tried first. */
    trying: create.isPending && create.variables.tried,
    submit: () => save(false),
    /** Makes it turned off and runs it once as a trial, which sends and changes nothing. */
    tryFirst: () => save(true),
  };
}

/** The form that changes a routine's name, instructions, schedule, check or extra channels. */
export function useEditRoutine({
  routine,
  botName,
  open,
  onSaved,
}: {
  routine: Routine;
  botName: string;
  open: boolean;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const words = useRoutineWords();
  const [draft, setDraft] = useState<RoutineDraft>(() => editDraft(routine, Date.now()));
  const [name, setName] = useState(routine.name);
  const [failure, setFailure] = useState<string | null>(null);
  const choices = useRoutineChoices(routine.botId, open);
  const owner = useSuperadmin();
  const save = useMutation({
    // The check first: a refused one leaves the rest of the routine as it was.
    mutationFn: async () => {
      const check = owner ? checkInput(draft, routine) : null;
      if (check) await client.routines.setCheck(check);
      return client.routines.update(updateInput(draft, routine, name));
    },
  });

  // Each opening starts from the routine as it is now.
  useEffect(() => {
    if (!open) return;
    setDraft(editDraft(routine, Date.now()));
    setName(routine.name);
    setFailure(null);
    // Only an opening resets the form; a refetch while it is open must not undo the person's edits.
  }, [open]);

  const other = routine.schedule.kind === "other";
  const kinds: WhenKind[] = other ? ["keep", ...WHEN_KINDS] : [...WHEN_KINDS];
  const problem = name.trim()
    ? draftProblem(draft, { now: Date.now(), needsInstruction: true })
    : "instruction";
  const when = draftWhen(draft);
  return {
    draft,
    setDraft,
    name,
    setName,
    kinds,
    keepText: routine.schedule.kind === "other" ? routine.schedule.text : words.schedule(routine),
    problem,
    owner,
    channels: choices.data?.channels ?? [],
    groups: choices.data?.groups ?? [],
    review: choices.data?.review === true,
    failure,
    footnote:
      problem === "start"
        ? t("routines.form.problem.start")
        : when
          ? t(`routines.form.footnote.${draft.result}`, {
              schedule:
                startWords(draft, words.words) ??
                describeWhen(when, words.words, draftClock(draft, words.now, routine)),
              name: botName,
            })
          : null,
    pending: save.isPending,
    submit: () => {
      if (problem || save.isPending) return;
      setFailure(null);
      save.mutate(undefined, {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
          tell({ tone: "success", text: t("routines.saved") });
          onSaved();
        },
        onError: (error) => setFailure(failureText(error, t("routines.saveFailed"))),
      });
    },
  };
}

/** Who can call a routine's webhook, by how each signs its calls. */
export const HOOK_SIGNERS: readonly HookSigner[] = ["standard", "github", "gitlab", "linear"];
/** While Hermes starts its listener, the state is read again this often. */
const STARTING_POLL_MS = 3000;

/** An address only this machine or its network reaches, which a service on the internet cannot call. */
export function privateAddress(address: string): boolean {
  try {
    const host = new URL(address).hostname.replace(/^\[|\]$/g, "");
    return (
      host === "localhost" ||
      host.endsWith(".local") ||
      host === "::1" ||
      /^(127|10)\./.test(host) ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^f[cd][0-9a-f]{2}:/i.test(host)
    );
  } catch {
    return false;
  }
}

/**
 * A routine's webhook: whether it is on and listened for, and for the superadmin the switch, a new
 * secret and the settings. `secret` is the one just made, shown once.
 */
export function useRoutineHook(botId: string, routineId: string) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const superadmin = useSuperadmin();
  const input = { botId, routineId };
  const hook = useQuery({
    ...orpc.routines.hook.queryOptions({ input }),
    refetchInterval: (query) =>
      query.state.data?.listener === "starting" ? STARTING_POLL_MS : false,
  });
  const [secret, setSecret] = useState<string | null>(null);
  const toggle = useMutation(orpc.routines.setHookOn.mutationOptions());
  const renew = useMutation(orpc.routines.saveHook.mutationOptions());
  const show = (next: RoutineHook) =>
    queryClient.setQueryData(orpc.routines.hook.queryKey({ input }), next);
  const current = hook.data?.hook ?? null;
  return {
    /** Undefined until it was read. */
    state: hook.data,
    superadmin,
    secret,
    hideSecret: () => setSecret(null),
    toggling: toggle.isPending,
    setOn: (on: boolean) =>
      toggle.mutate(
        { ...input, on },
        {
          onSuccess: show,
          onError: (error) =>
            tell({ tone: "error", text: failureText(error, t("routines.hook.toggleFailed")) }),
        },
      ),
    renewing: renew.isPending,
    newSecret: () => {
      if (!current) return;
      renew.mutate(
        { ...input, signer: current.signer, events: current.events, newSecret: true },
        {
          onSuccess: ({ secret: made, ...next }) => {
            show(next);
            setSecret(made);
          },
          onError: (error) =>
            tell({ tone: "error", text: failureText(error, t("routines.hook.saveFailed")) }),
        },
      );
    },
    /** Takes what the settings form saved. */
    saved: ({ secret: made, ...next }: RoutineHook & { secret: string | null }) => {
      show(next);
      setSecret(made);
      tell({ tone: "success", text: t("routines.hook.saved") });
    },
    /** Reads the webhook again, after messaging restarted. */
    reread: () => queryClient.invalidateQueries({ queryKey: orpc.routines.hook.key() }),
  };
}

/** One condition as the form holds it: its values are one line, set apart by commas. */
interface RuleDraft {
  key: number;
  field: string;
  test: HookRule["test"];
  words: string;
}

let ruleKeys = 0;
const draftRule = (rule?: HookRule): RuleDraft => ({
  key: ++ruleKeys,
  field: rule?.field ?? "",
  test: rule?.test ?? "has",
  words: rule?.values.join(", ") ?? "",
});

/** The condition a draft means: null for an empty one, "bad" for one that cannot be saved. */
function ruleOf({ field, test, words }: RuleDraft): HookRule | "bad" | null {
  const values = words
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean);
  const path = field.trim();
  if (!path && values.length === 0) return null;
  return hookRuleSchema.safeParse({ ...(path ? { field: path } : {}), test, values }).data ?? "bad";
}

const RUNS_AT_FIRST = 30;

/**
 * The webhook's settings form: who calls it, for which events, what a call has to hold, how many
 * runs an hour it may start, and a secret the service gave.
 */
export function useHookForm({
  botId,
  routineId,
  current,
  open,
  onSaved,
}: {
  botId: string;
  routineId: string;
  current: RoutineHook["hook"];
  open: boolean;
  onSaved: (saved: RoutineHook & { secret: string | null }) => void;
}) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const failureText = useFailureText();
  const [signer, setSigner] = useState<HookSigner>("standard");
  const [events, setEvents] = useState("");
  const [secret, setSecret] = useState("");
  const [rules, setRules] = useState<RuleDraft[]>([]);
  const [perHour, setPerHour] = useState(String(RUNS_AT_FIRST));
  const [failure, setFailure] = useState<string | null>(null);
  const save = useMutation(orpc.routines.saveHook.mutationOptions());

  useEffect(() => {
    if (!open) return;
    setSigner(current?.signer ?? "standard");
    setEvents(current?.events.join(", ") ?? "");
    setSecret("");
    setRules(current?.rules.length ? current.rules.map(draftRule) : [draftRule()]);
    setPerHour(String(current?.perHour ?? RUNS_AT_FIRST));
    setFailure(null);
    // Only an opening resets the form; a refetch while it is open keeps the person's edits.
  }, [open]);

  const list = events
    .split(",")
    .map((each) => each.trim())
    .filter(Boolean);
  const pasted = secret.trim();
  const badSecret = pasted !== "" && !/^[\x21-\x7e]{16,256}$/.test(pasted);
  const meant = rules.map(ruleOf);
  const runs = Number(perHour);
  const badRuns = !Number.isInteger(runs) || runs < 1 || runs > RUNS_PER_HOUR_MAX;
  const bad = badSecret || badRuns || meant.includes("bad");
  return {
    rules: rules.map((rule, at) => ({ ...rule, bad: meant[at] === "bad" })),
    valuesMax: HOOK_VALUES_MAX,
    changeRule: (key: number, change: Partial<Omit<RuleDraft, "key">>) =>
      setRules((all) => all.map((rule) => (rule.key === key ? { ...rule, ...change } : rule))),
    /** Undefined once there are as many as a webhook takes. */
    addRule:
      rules.length < HOOK_RULES_MAX ? () => setRules((all) => [...all, draftRule()]) : undefined,
    dropRule: (key: number) => setRules((all) => all.filter((rule) => rule.key !== key)),
    perHour,
    setPerHour,
    badRuns,
    runsMax: RUNS_PER_HOUR_MAX,
    bad,
    signer,
    setSigner,
    events,
    setEvents,
    secret,
    setSecret,
    badSecret,
    failure,
    pending: save.isPending,
    submit: () => {
      if (bad || save.isPending) return;
      setFailure(null);
      save.mutate(
        {
          botId,
          routineId,
          signer,
          events: list,
          rules: meant.filter((rule): rule is HookRule => rule !== null && rule !== "bad"),
          perHour: runs,
          ...(pasted ? { secret: pasted } : {}),
        },
        {
          onSuccess: onSaved,
          onError: (error) => setFailure(failureText(error, t("routines.hook.saveFailed"))),
        },
      );
    },
  };
}

/** Sends the webhook a signed call with a sample in it, so a rule is seen to work before a service calls. */
export function useHookTrial({
  botId,
  routineId,
  events,
  onStarted,
}: {
  botId: string;
  routineId: string;
  events: readonly string[];
  onStarted: () => void;
}) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const words = useCallWords();
  const [picked, setPicked] = useState<string | null>(null);
  const [written, setWritten] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const attempt = useMutation(orpc.routines.tryHook.mutationOptions());
  const event = picked && events.includes(picked) ? picked : events[0];
  const sample = written ?? JSON.stringify({ message: t("routines.hook.trial.example") }, null, 2);
  const bad = sampleOf(sample) === null;
  return {
    event,
    setEvent: setPicked,
    sample,
    setSample: setWritten,
    bad,
    failure,
    forget: () => setFailure(null),
    pending: attempt.isPending,
    submit: () => {
      if (bad || attempt.isPending) return;
      setFailure(null);
      attempt.mutate(
        { botId, routineId, sample, ...(event ? { event } : {}) },
        {
          onSuccess: ({ trial, rule }) => {
            void queryClient.invalidateQueries({ queryKey: orpc.routines.calls.key() });
            if (trial === "started") onStarted();
            else if (trial === "skipped" && rule)
              setFailure(t("routines.hook.trial.missed", { rule: words.rule(rule) }));
            else setFailure(t(`routines.hook.trial.${trial}`));
          },
          onError: (error) => setFailure(failureText(error, t("routines.hook.trial.failed"))),
        },
      );
    },
  };
}
