import type {
  AvailableComputer,
  CommandPlace,
  ComputerStatus,
} from "@novogent/api/schemas/computer";
import { joinList, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { CARRY_ON_MESSAGE, computerTileNote } from "../computer/state.ts";
import type { MarkMessage } from "../react/use-bot-chat.ts";
import { errorCode } from "../voice/problems.ts";
import { useApi } from "./api.ts";
import { changeCached } from "./change-cached.ts";
import { useOnlyOwnComputer } from "./work-place.ts";

/**
 * One Bot's computer, read again every `every` milliseconds where the sign has to follow it, and
 * not at all while `watched` is false.
 */
export function useComputerStatus(botId: string, viewer: string, every?: number, watched = true) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.computer.status.queryOptions({ input: { botId, viewer } }),
    enabled: watched,
    meta: { ownErrorState: true },
    ...(every ? { refetchInterval: every } : {}),
  });
}

/** The Bot page's Computer tile: "Off", "Setting up", "On" or "In use by you", lit while it is on. */
export function useComputerTile(botId: string, viewer: string) {
  const { t } = useTranslation();
  const status = useComputerStatus(botId, viewer);
  const label = t("computer.tile.label");
  if (status.isError) return { label, note: t("computer.tile.error") };
  if (!status.data) return { label };
  const note = computerTileNote(status.data);
  return { label, note: t(note.key), live: note.live };
}

/**
 * One Bot's computer as this app sees it, read again every few seconds while the page is open
 * (every second while a setup runs), with every action on it. Each action's answer is the new
 * status, so the screen moves at once. `viewer` is the app's key for its live views, and `sentFrom`
 * names the computer a message leaves from.
 */
export function useComputer(
  botId: string,
  name: string,
  { viewer, sentFrom }: { viewer: string; sentFrom?: MarkMessage },
) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const input = { botId, viewer };
  const statusQuery = orpc.computer.status.queryOptions({ input });
  const status = useQuery({
    ...statusQuery,
    meta: { ownErrorState: true },
    refetchInterval: (query) => {
      const data = query.state.data;
      const setup = data?.availability === "available" ? data.setup : null;
      return setup?.phase === "running" || setup?.phase === "password" ? 1000 : 2500;
    },
  });
  const settle = (next: ComputerStatus) => {
    queryClient.setQueryData(statusQuery.queryKey, next);
    void queryClient.invalidateQueries({ queryKey: orpc.computer.key() });
  };
  const failed = (fallback: string) => (error: unknown) => {
    const code = errorCode(error);
    tell({
      tone: "error",
      text:
        code === "COMPUTER_IN_USE"
          ? t("computer.toast.inUse")
          : code === "COMPUTER_OFF"
            ? t("computer.toast.off")
            : code === "SETUP_BUSY"
              ? t("computer.setup.busy")
              : fallback,
    });
    void status.refetch();
  };

  const [carrying, setCarrying] = useState(false);
  const carryOn = async () => {
    setCarrying(true);
    try {
      const from = await sentFrom?.({ botId, topic: null });
      await client.bots.send({ botId, text: CARRY_ON_MESSAGE, ...from });
      tell({ text: t("computer.toast.carriedOn", { name }) });
    } catch {
      tell({ tone: "error", text: t("computer.toast.changeFailed") });
    } finally {
      setCarrying(false);
    }
  };

  const start = useMutation({
    mutationFn: () => client.computer.start(input),
    onSuccess: settle,
    onError: failed(t("computer.toast.startFailed")),
  });
  const stop = useMutation({
    mutationFn: (force: boolean) => client.computer.stop({ botId, force }),
    onSuccess: settle,
    onError: failed(t("computer.toast.stopFailed")),
  });
  const takeOver = useMutation({
    mutationFn: () => client.computer.takeOver(input),
    onSuccess: settle,
    onError: failed(t("computer.toast.takeOverFailed")),
  });
  const giveBack = useMutation({
    mutationFn: async (force: boolean) => {
      // A Bot that asked for the person is told by the server; one that did not may be told here.
      const before = status.data;
      const asked = before?.availability === "available" && before.ask !== null;
      return { next: await client.computer.giveBack({ ...input, force }), asked };
    },
    onSuccess: ({ next, asked }) => {
      settle(next);
      if (next.availability !== "available" || next.control !== "bot") return;
      if (asked) tell({ text: t("computer.toast.handedBack", { name }) });
      else
        tell({
          text: t("computer.toast.gaveBack", { name }),
          action: {
            label: t("computer.actions.carryOn", { name }),
            onPress: () => void carryOn(),
          },
        });
    },
    onError: failed(t("computer.toast.giveBackFailed")),
  });
  const setUp = useMutation({
    mutationFn: () => client.computer.setUp({ botId }),
    onSuccess: settle,
    onError: failed(t("computer.setup.startFailed")),
  });
  const answer = useMutation({
    mutationFn: (password: string | null) => client.computer.answerSetup({ botId, password }),
    onSettled: () => void status.refetch(),
  });

  return {
    status,
    start,
    stop,
    takeOver,
    giveBack,
    setUp,
    answer,
    carrying,
    busy: start.isPending || stop.isPending || takeOver.isPending || giveBack.isPending,
  };
}

/** A still of the computer's screen, new every two seconds while `on` and the app is in view. */
export function useComputerStill(botId: string, on: boolean): string | null {
  const { orpc } = useApi();
  const still = useQuery({
    ...orpc.computer.still.queryOptions({ input: { botId } }),
    enabled: on,
    refetchInterval: on ? 2000 : false,
    meta: { ownErrorState: true },
    placeholderData: (previous) => previous,
  });
  return still.data?.picture ?? null;
}

/** Whether the Bot's browser opens on this computer; a change shows at once and undoes itself on a refusal. */
export function useBrowserOnScreen(botId: string) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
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
        tell({ tone: "error", text: t("computer.toast.changeFailed") });
      },
    }),
  );
  return { settings: settings.data, change };
}

/** The technical side in rows: screen size, where it runs, free memory, what is missing. */
export function useComputerDetails(status: AvailableComputer): [string, string][] {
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
  if (status.memoryAvailableMb !== null)
    rows.push([
      t("computer.details.memory"),
      t("computer.details.memoryValue", {
        value: new Intl.NumberFormat(i18n.language).format(status.memoryAvailableMb),
      }),
    ]);
  if (status.missing.length)
    rows.push([t("computer.details.missing"), joinList(status.missing, i18n.language)]);
  if (status.blocker) rows.push([t("computer.details.blocker"), status.blocker]);
  return rows;
}

const KNOWN = ["local", "docker", "modal", "daytona", "ssh"] as const;
type Known = (typeof KNOWN)[number];
const known = (name: string): name is Known => (KNOWN as readonly string[]).includes(name);

/** Hermes's own reason for refusing a place. */
function refusalOf(error: unknown): string {
  const data = error && typeof error === "object" && "data" in error ? error.data : null;
  return data && typeof data === "object" && "reason" in data && typeof data.reason === "string"
    ? data.reason
    : "";
}

/**
 * Where the Bot runs its commands: this server, a container or a cloud sandbox Hermes offers, each
 * with whether it is ready or what it still needs. The owner moves the Bot to a ready place; the
 * other Bots keep theirs, and everyone else reads the choice.
 */
export function useCommandPlaces(botId: string, name: string) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const query = orpc.computer.commandPlaces.queryOptions({ input: { botId } });
  const places = useQuery({ ...query, meta: { ownErrorState: true } });
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const ownOnly = useOnlyOwnComputer() === true;

  const needOf = (place: CommandPlace, key: Known | null): string | null => {
    if (place.status === "ready")
      return place.name === "ssh" && place.detail
        ? t("computer.commands.sshTarget", { target: place.detail })
        : null;
    if (key === null || key === "local")
      return place.detail ?? t("computer.commands.needs.unavailable");
    if (place.status === "unavailable")
      return key === "docker"
        ? t("computer.commands.needs.dockerUnreachable")
        : t("computer.commands.needs.unavailable");
    return t(`computer.commands.needs.${key}`);
  };
  const labelOf = (place: CommandPlace) =>
    known(place.name) ? t(`computer.commands.places.${place.name}.label`) : place.label;

  const change = useMutation(
    orpc.computer.setCommandPlace.mutationOptions({
      onSuccess: (next, { place }) => {
        queryClient.setQueryData(query.queryKey, next);
        void queryClient.invalidateQueries({
          queryKey: orpc.computer.status.key({ input: { botId } }),
        });
        const moved = next.places.find((row) => row.name === place);
        tell({
          tone: "success",
          text: t("computer.commands.moved", { name, place: moved ? labelOf(moved) : place }),
        });
      },
      onError: (error) => {
        const code = errorCode(error);
        const reason = code === "PLACE_REFUSED" ? refusalOf(error) : "";
        if (code === "PLACE_NOT_READY") void places.refetch();
        tell({
          tone: "error",
          text: reason
            ? t("computer.commands.refused", { reason })
            : code === "PLACE_NOT_READY"
              ? t("computer.commands.notReady")
              : code === "COMPUTER_STARTING"
                ? t("computer.commands.starting", { name })
                : t("computer.commands.failed", { name }),
        });
      },
    }),
  );

  const list = places.data?.places ?? [];
  const active = list.find((place) => place.active)?.name ?? "local";
  return {
    places,
    owner,
    /** Known to be somebody who only reads the choice. */
    ownerOnly: access.data?.superadmin === false,
    change,
    /** The choice follows the pick while it is saved, and falls back to the saved place on a refusal. */
    value: change.isPending ? change.variables.place : active,
    /** Each place in Novogent's words, or Hermes's own for one a plugin adds; `note` is what it needs. */
    options: list.map((place) => {
      const key = known(place.name) ? place.name : null;
      const elsewhere = ownOnly && key !== "local" && key !== "docker";
      const need = elsewhere ? t("computer.commands.ownComputerOnly") : needOf(place, key);
      const stuck = place.active && (elsewhere || place.status !== "ready");
      const hint = key ? t(`computer.commands.places.${key}.hint`, { name }) : place.description;
      return {
        value: place.name,
        label: labelOf(place),
        hint: key === "docker" ? `${hint} ${t("company.policy.ownComputer.container")}` : hint,
        note:
          stuck && !elsewhere && need
            ? `${need} ${t("computer.commands.stuck", { name })}`
            : (need ?? undefined),
        /** The Bot stands in a place that does not work. */
        stuck,
        disabled:
          !owner || change.isPending || elsewhere || (!place.active && place.status !== "ready"),
      };
    }),
  };
}
