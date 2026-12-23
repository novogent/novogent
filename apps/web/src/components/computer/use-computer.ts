import type { ComputerStatus } from "@novogent/api/schemas/computer";
import { CARRY_ON_MESSAGE } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { useSentFrom } from "@/lib/sent-from";
import { client, orpc } from "@/utils/orpc";

import { PAGE_VIEWER } from "./screen-stream";

/** Codes the computer procedures refuse with, as a client reads them. */
const codeOf = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";

/**
 * One Bot's computer as this page sees it, read again every few seconds while the page is open
 * (every second while a setup runs), with every action on it. Each action's answer is the new
 * status, so the screen moves at once.
 */
export function useComputer(botId: string, name: string, options: { refresh?: boolean } = {}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const input = { botId, viewer: PAGE_VIEWER };
  const statusQuery = orpc.computer.status.queryOptions({ input });
  const status = useQuery({
    ...statusQuery,
    meta: { ownErrorState: true },
    refetchInterval: (query) => {
      if (options.refresh === false) return false;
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
    const code = codeOf(error);
    toast.error(
      code === "COMPUTER_IN_USE"
        ? t("computer.toast.inUse")
        : code === "COMPUTER_OFF"
          ? t("computer.toast.off")
          : code === "SETUP_BUSY"
            ? t("computer.setup.busy")
            : fallback,
    );
    void status.refetch();
  };

  const sentFrom = useSentFrom();
  const [carrying, setCarrying] = useState(false);
  const carryOn = async () => {
    setCarrying(true);
    try {
      const from = await sentFrom({ botId, topic: null });
      await client.bots.send({ botId, text: CARRY_ON_MESSAGE, ...from });
      toast(t("computer.toast.carriedOn", { name }));
    } catch {
      toast.error(t("computer.toast.changeFailed"));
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
      if (asked) toast(t("computer.toast.handedBack", { name }));
      else
        toast(t("computer.toast.gaveBack", { name }), {
          action: { label: t("computer.actions.carryOn", { name }), onClick: () => void carryOn() },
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

/** A still of the computer's screen every two seconds while `on` and the page is in view. */
export function useComputerStill(botId: string, on: boolean) {
  return useQuery({
    ...orpc.computer.still.queryOptions({ input: { botId } }),
    enabled: on,
    refetchInterval: on ? 2000 : false,
    meta: { ownErrorState: true },
    placeholderData: (previous) => previous,
  });
}
