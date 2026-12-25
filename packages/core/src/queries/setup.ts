import type { Bot } from "@novogent/api/schemas/bots";
import type { Onboarding, SetupState, WorkspacePurpose } from "@novogent/api/schemas/setup";
import {
  createWorkspaceSchema,
  type Workspace,
  type WorkspaceStep,
} from "@novogent/api/schemas/workspaces";
import { useLanguage, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  arrivals,
  botDraftFromTemplate,
  cappedCount,
  editBotDraft,
  namesLine,
  newBotInput,
  type BotDraft,
} from "../index.ts";
import {
  canShow,
  firstMissing,
  isFresh,
  parseWelcomeMemory,
  serializeWelcomeMemory,
  shouldWelcome,
  WELCOME_MEMORY_KEY,
  withLooked,
  withSkipped,
  type WelcomeMemory,
  type WelcomeStep,
  type WelcomeTarget,
} from "../onboarding/flow.ts";
import { nextOnboardingStep } from "../onboarding/readiness.ts";
import { useApi, type Api } from "./api.ts";
import { useMaking } from "./setup-making.ts";

/** Where a device keeps what it remembers of the welcome. */
export interface WelcomeStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

/** How the welcome moves and remembers on this device. */
export interface WelcomeDevice {
  storage: WelcomeStorage;
  /** Moves to a step, or out of the welcome, in place of the current page. Keeps its identity. */
  go: (target: WelcomeTarget) => void;
}

/** The address of each step, and the app's home past them. */
export const WELCOME_PATHS = {
  welcome: "/welcome",
  look: "/welcome/look",
  connect: "/welcome/connect",
  done: "/welcome/done",
  arrived: "/welcome/arrived",
  waiting: "/welcome/waiting",
  home: "/",
} as const satisfies Record<WelcomeTarget, string>;

/** The welcome's question to the server; short-lived, so a finished step is seen on the next read. */
export const setupQuery = (orpc: Api["orpc"]) => ({
  ...orpc.setup.state.queryOptions(),
  staleTime: 15_000,
  retry: 1,
  meta: { ownErrorState: true },
});

export function useSetupState(refetchInterval?: number) {
  const { orpc } = useApi();
  return useQuery({ ...setupQuery(orpc), ...(refetchInterval ? { refetchInterval } : {}) });
}

/** When the welcome's gathering of Bots has landed. */
const LANDED_MS = 1900;

/** The welcome's first moment: `ready` once it landed, a tap settled it or motion is `reduced`. */
export function useWelcomeMoment(reduced: boolean) {
  const [settled, setSettled] = useState(false);
  const [landed, setLanded] = useState(false);
  const ready = landed || settled || reduced;
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setLanded(true), LANDED_MS);
    return () => clearTimeout(timer);
  }, [ready]);
  return { settled, ready, settle: () => setSettled(true) };
}

/** What this device remembers of the welcome; a store that keeps nothing remembers nothing. */
export const readWelcomeMemory = (storage: WelcomeStorage): WelcomeMemory =>
  parseWelcomeMemory(storage.getItem(WELCOME_MEMORY_KEY));

export function rememberWelcome(
  storage: WelcomeStorage,
  change: (memory: WelcomeMemory) => WelcomeMemory,
): WelcomeMemory {
  const next = change(readWelcomeMemory(storage));
  storage.setItem(WELCOME_MEMORY_KEY, serializeWelcomeMemory(next));
  return next;
}

/** How long opening the home waits on Hermes before it shows the app and asks again later. */
const GATE_WAIT_MS = 2500;

/**
 * Whether opening the home should go to the welcome: an installation still waiting for its model
 * or first Bot, unless this device skipped those steps. A slow or unreachable Hermes never holds
 * the home; the last answer read here decides, else nothing does.
 */
export async function welcomeFirst(
  queryClient: QueryClient,
  orpc: Api["orpc"],
  storage: WelcomeStorage,
): Promise<boolean> {
  const options = setupQuery(orpc);
  const cached = queryClient.getQueryData(options.queryKey);
  const fresh = await Promise.race([
    queryClient.fetchQuery(options).catch(() => undefined),
    new Promise<undefined>((resolve) => setTimeout(resolve, GATE_WAIT_MS)),
  ]);
  const state = fresh ?? cached;
  return state ? shouldWelcome(state, readWelcomeMemory(storage)) : false;
}

/**
 * The setup state for `step`, moving on to the first step still missing when this one no longer
 * fits (a model got connected, the owner finished). `hold` keeps the step while it finishes its
 * own work and moves on by itself.
 */
export function useSetupStep(
  step: WelcomeStep,
  { storage, go }: WelcomeDevice,
  { hold = false, refetchInterval }: { hold?: boolean; refetchInterval?: number } = {},
) {
  const setup = useSetupState(refetchInterval);
  const state: SetupState | undefined = setup.data;
  const fits = state ? canShow(step, state) : false;
  useEffect(() => {
    if (state && !fits && !hold) go(firstMissing(state, readWelcomeMemory(storage)));
  }, [state, fits, hold, go, storage]);
  return { setup, state: fits || hold ? state : undefined };
}

/**
 * The first screen, once per device: `begin` goes to the first step still missing; someone who has
 * seen it here goes there straight away.
 */
export function useWelcomeStart({ storage, go }: WelcomeDevice) {
  const setup = useSetupState();
  const [started, setStarted] = useState(() => readWelcomeMemory(storage).seen);
  const state = setup.data;
  useEffect(() => {
    if (started && state) go(firstMissing(state, readWelcomeMemory(storage)));
  }, [started, state, go, storage]);
  return {
    setup,
    started,
    begin: () => {
      rememberWelcome(storage, (memory) => ({ ...memory, seen: true }));
      setStarted(true);
    },
  };
}

/** Moves on from the language and look, which need nothing from Hermes. */
export function useLooked({ storage, go }: WelcomeDevice) {
  const setup = useSetupState();
  return () => {
    const memory = rememberWelcome(storage, withLooked);
    go(setup.data ? firstMissing(setup.data, memory) : "welcome");
  };
}

/** What the model step learned after a service was connected. */
export type ConnectCheck =
  | { kind: "checking" }
  | { kind: "unusable"; name: string }
  | { kind: "unreachable" };

/**
 * After a service was connected: asks Hermes whether the main Bot can now think with it, and moves
 * on only when it can. `skip` leaves the model for Settings.
 */
export function useConnectCheck(state: SetupState, { storage, go }: WelcomeDevice) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const [check, setCheck] = useState<ConnectCheck | null>(null);
  const connected = useCallback(
    async (name: string) => {
      setCheck({ kind: "checking" });
      void queryClient.invalidateQueries({
        queryKey: orpc.accounts.key({ input: { home: "primary" } }),
      });
      void queryClient.invalidateQueries({ queryKey: orpc.bots.key() });
      try {
        const next = await queryClient.fetchQuery({ ...setupQuery(orpc), staleTime: 0 });
        if (next.model === "missing") {
          setCheck({ kind: "unusable", name });
          return;
        }
        setCheck(null);
        // Connected here, not skipped: the memory on this device stays as it was.
        go(firstMissing(next, withSkipped(readWelcomeMemory(storage), "connect")));
      } catch {
        setCheck({ kind: "unreachable" });
      }
    },
    [queryClient, orpc, go, storage],
  );
  return {
    checking: check?.kind === "checking",
    problem:
      check === null || check.kind === "checking"
        ? null
        : check.kind === "unreachable"
          ? t("onboarding.connect.unreachable")
          : check.name
            ? t("onboarding.connect.unusable", { name: check.name })
            : t("onboarding.connect.unusableUnnamed"),
    connected,
    skip: () =>
      go(
        firstMissing(
          state,
          rememberWelcome(storage, (memory) => withSkipped(memory, "connect")),
        ),
      ),
  };
}

/** What the note names as still to come while the owner is not done. */
export function useWaitingFor(state: SetupState): { key: string; text: string }[] {
  const { t } = useTranslation();
  return [
    { key: "model", done: state.model !== "missing", text: t("onboarding.waiting.model") },
    { key: "bot", done: !isFresh(state), text: t("onboarding.waiting.bot") },
  ].flatMap(({ key, done, text }) => (done ? [] : [{ key, text }]));
}

/** The Bots Hermes already has, in the order they arrive; undefined while either read is out. */
export function useArrivals(state: SetupState | undefined) {
  const { orpc } = useApi();
  const list = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  return {
    pending: list.isPending,
    // Without the list, the main Bot still arrives from the setup answer.
    bots: state && !list.isPending ? arrivals(state.bots, list.data ?? [state.main]) : undefined,
  };
}

/** What the arrival says of the Bots already here and their chats. */
export function useArrivalWords(bots: readonly Bot[], chats: number | null) {
  const { t, i18n } = useTranslation();
  const line = namesLine(
    bots.map((bot) => bot.name),
    bots.length,
  );
  const who = new Intl.ListFormat(i18n.language, { type: "conjunction" }).format([
    ...line.names,
    ...(line.more > 0 ? [t("onboarding.arrived.more", { count: line.more })] : []),
  ]);
  const counted = chats === null ? null : cappedCount(chats);
  return {
    title: t("onboarding.arrived.title", { count: bots.length }),
    body:
      chats !== null && chats > 0
        ? t("onboarding.arrived.withChats", { who })
        : t("onboarding.arrived.ready", { who, count: bots.length }),
    counts: counted
      ? t("onboarding.arrived.counts", {
          bots: t("onboarding.arrived.bots", { count: bots.length }),
          chats: counted.capped
            ? t("onboarding.arrived.chatsCapped")
            : t("onboarding.arrived.chats", { count: counted.count }),
        })
      : null,
    start:
      bots.length === 1 ? t("onboarding.arrived.openChat") : t("onboarding.arrived.openRoster"),
  };
}

/** Gives the main Bot the owner's name for it, and the look and habits of its ready-made role. */
async function shapeMainBot(
  client: Api["client"],
  state: SetupState,
  draft: BotDraft | undefined,
  name: string | undefined,
): Promise<Bot> {
  if (!draft) throw new Error("the main Bot's role could not be read");
  const saved = await client.botAdmin.update({
    botId: state.main.id,
    ...newBotInput(name === undefined ? draft : editBotDraft(draft, { name })),
  });
  return saved.bot;
}

/**
 * Meeting the main Bot: a fresh workspace names and shapes it once, and only an explicit choice of
 * a purpose starts a turn in its chat. `stage` is the screen to show.
 */
export function useMeetMainBot(state: SetupState | undefined) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [purpose, choose] = useState<WorkspacePurpose | null>();
  const [name, setName] = useState<string>();
  const [shaped, setShaped] = useState<Bot | null>(null);
  const start = useMutation({
    mutationFn: (selected: WorkspacePurpose) => client.setup.begin({ language, purpose: selected }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.settings.key() }),
  });
  const { mutate: begin } = start;
  const shaping = useRef(false);
  const fresh = state !== undefined && isFresh(state);
  const role = useQuery({
    ...orpc.templates.role.queryOptions({ input: { id: "main", language } }),
    enabled: fresh && state.canSetUp,
  });
  const draft = useMemo(() => role.data && botDraftFromTemplate(role.data, []), [role.data]);
  // Without its role there is no look to give and no name to suggest: the save below says so.
  const naming = fresh && !shaped && name === undefined && !role.isLoadingError;
  const ask = fresh && state.model !== "missing" && purpose === undefined && !shaped;

  useEffect(() => {
    if (!state?.canSetUp || !fresh || naming || ask || shaping.current) return;
    shaping.current = true;
    void shapeMainBot(client, state, draft, name)
      .then(
        (bot) => {
          // The chat shows the Bot as saved before the list is read again.
          queryClient.setQueryData<Bot[]>(orpc.bots.list.queryKey(), (list) =>
            list?.map((each) => (each.id === bot.id ? bot : each)),
          );
          return bot;
        },
        () => {
          tell({ tone: "error", text: t("onboarding.done.lookFailed") });
          return state.main;
        },
      )
      .then((bot) => {
        setShaped(bot);
        void queryClient.invalidateQueries({ queryKey: orpc.setup.key() });
        if (purpose && state.model !== "missing") {
          begin(purpose);
          return;
        }
        // Nothing is sent without a choice; the Bot still leads the setup once the owner writes.
        // Settings, Setup starts it where this call did not arrive.
        void client.setup.startOnboarding({ purpose: null }).catch(() => {});
      });
  }, [state, fresh, naming, ask, draft, name, purpose, begin, t, queryClient, client, orpc, tell]);

  const needsModel = state?.model === "missing";
  const failed = start.isError && !needsModel ? start.variables : undefined;
  const stage =
    !state || (naming && !draft)
      ? "wait"
      : naming
        ? "name"
        : ask
          ? "purpose"
          : (fresh && !shaped) || start.isPending
            ? "wait"
            : failed
              ? "failed"
              : "done";
  return {
    stage,
    bot: shaped ?? state?.main,
    draft,
    needsModel,
    setName,
    choose,
    /** The purpose whose first conversation did not start. */
    failed,
    retry: () => failed && begin(failed),
  } as const;
}

/**
 * Names a new workspace on this server, follows the server's steps, then opens it with `openUrl`.
 * A failure keeps the name for another try.
 */
export function useNewWorkspace(openUrl: (url: string) => Promise<void>) {
  const { client, orpc } = useApi();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [failed, setFailed] = useState(false);
  const { making, make } = useMaking<string, WorkspaceStep, Workspace>();
  const open = useMutation({
    retry: false,
    networkMode: "always",
    // The address can carry a setup code. Keep it out of the mutation cache.
    mutationFn: async (id: string) => {
      const { url } = await client.workspaces.open({ id });
      await openUrl(url);
    },
  });
  /** Resolves to false when the name cannot be used, so the field takes the focus. */
  const create = async (): Promise<boolean> => {
    const parsed = createWorkspaceSchema.safeParse({ name });
    if (!parsed.success) {
      setInvalid(true);
      return false;
    }
    setFailed(false);
    try {
      const saved = await make(parsed.data.name, (signal) =>
        client.workspaces.create(parsed.data, { signal }),
      );
      if (saved) open.mutate(saved.id);
    } catch {
      setFailed(true);
    } finally {
      void queryClient.invalidateQueries({ queryKey: orpc.workspaces.list.key() });
    }
    return true;
  };
  return {
    name,
    rename: (next: string) => {
      setName(next);
      setInvalid(false);
    },
    invalid,
    failed,
    making,
    create,
    openFailed: open.isError,
    opening: open.isPending,
    openAgain: () => {
      if (open.variables) open.mutate(open.variables);
    },
  };
}

/** Whether this person has a list of the server's workspaces: only the owner of the first one. */
export function useWorkspaceOwner() {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.workspaces.list.queryOptions(),
    meta: { ownErrorState: true },
    networkMode: "always",
    retry: false,
  });
}

/**
 * The owner's setup with the main Bot: how each step stands, closing it, and starting it, after
 * which `onStarted` opens the Bot's chat.
 */
export function useOnboardingProgress(onStarted: () => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const setup = useQuery(orpc.setup.onboarding.queryOptions());
  const keep = (next: Onboarding | null) => {
    queryClient.setQueryData(orpc.setup.onboarding.queryKey(), next);
    // The main Bot's chat offers a first piece of work only while the setup runs.
    void queryClient.invalidateQueries({ queryKey: orpc.bots.starters.key() });
  };
  const onError = () => tell({ tone: "error", text: t("readiness.onboarding.failed") });
  const start = useMutation({
    mutationFn: () => client.setup.startOnboarding({}),
    onSuccess: (next) => {
      keep(next);
      onStarted();
    },
    onError,
  });
  const close = useMutation({
    mutationFn: () => client.setup.closeOnboarding(),
    onSuccess: keep,
    onError,
  });
  const onboarding = setup.data;
  const running = onboarding?.status === "running";
  const next = onboarding ? nextOnboardingStep(onboarding) : null;
  return {
    ready: onboarding !== undefined,
    onboarding,
    running,
    finished: onboarding?.steps.every(({ state }) => state === "done") === true,
    /** What a step's row says at its end. */
    detail: ({ id, state }: Onboarding["steps"][number]): string | null =>
      state === "open"
        ? running && id === next
          ? t("readiness.onboarding.next")
          : null
        : t(`readiness.onboarding.${state}`),
    start,
    close,
  };
}
