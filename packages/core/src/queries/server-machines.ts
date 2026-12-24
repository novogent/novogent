import type { AppRouterClient } from "@novogent/api/routers/index";
import { machineLabel, type Machine, type PairingRequest } from "@novogent/api/schemas/enrollment";
import { joinList, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { useApi } from "./api.ts";
import { useOnlyOwnComputer } from "./work-place.ts";

// The computers whose Hermes works for this company, and pairing another one.

/** The computers linked to this workspace, the server's own first. */
export function useMachines() {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const machines = useQuery({
    ...orpc.settings.machines.queryOptions(),
    meta: { ownErrorState: true },
  });
  return {
    machines,
    refresh: () => void machines.refetch(),
    /** The company's rule keeps Bots on their own computer, so no other one is paired. */
    ownOnly: useOnlyOwnComputer() === true,
    nameOf: (machine: Machine) =>
      machine.primary
        ? t("settings.machines.primary")
        : (machine.label ??
          machine.address ??
          t("settings.machines.unnamed", { id: machine.identity.slice(0, 8) })),
  };
}

/** Which Novogent plugin another computer runs and what of it is on. */
export function usePluginLine(machine: Machine): string {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const capabilities = useQuery({
    ...orpc.capabilities.read.queryOptions({ input: { home: machine.id } }),
    staleTime: 0,
    retry: 1,
    meta: { ownErrorState: true },
  });
  if (capabilities.isError || capabilities.isPaused) return t("settings.machines.pluginFailed");
  const parts: string[] = [t("settings.server.plugin")];
  if (capabilities.isPending || capabilities.isFetching) {
    parts.push(t("settings.server.checking"));
  } else if (capabilities.data.plugin) {
    parts.push(
      capabilities.data.plugin.version,
      joinList(capabilities.data.modules, i18n.language) || t("settings.machines.noModules"),
    );
  } else {
    parts.push(t("settings.server.pluginOff"));
  }
  return parts.join(" · ");
}

type PairingGrant = Awaited<ReturnType<AppRouterClient["settings"]["pairMachine"]>>;
type MachineStep = "details" | "rename" | "rotate" | "revoke";

/**
 * One computer's sheet, or pairing a new one without `machine`. It has to unmount when the sheet
 * closes: a one-time code lives only here and never enters the query or mutation cache.
 */
export function useMachinePanel(machine: Machine | undefined, refresh: () => void) {
  const { t } = useTranslation();
  const { client, orpc } = useApi();
  const [step, setStep] = useState<MachineStep>("details");
  const [label, setLabel] = useState(machine?.label ?? "");
  const [grant, setGrant] = useState<PairingGrant | "expired" | null>(null);
  const [pairing, setPairing] = useState(false);
  const [pairFailed, setPairFailed] = useState(false);
  const manage = useMutation(
    orpc.settings.manageMachine.mutationOptions({
      onSuccess: ({ ok }) => {
        if (ok) setStep("details");
      },
      onSettled: refresh,
    }),
  );
  const busy = pairing || manage.isPending;

  const expiresAt = grant && grant !== "expired" ? grant.expiresAt : null;
  useEffect(() => {
    if (expiresAt === null) return;
    const timer = setTimeout(() => setGrant("expired"), Math.max(0, expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [expiresAt]);

  async function pair(input: PairingRequest) {
    if (busy) return;
    setPairing(true);
    setPairFailed(false);
    try {
      const issued = await client.settings.pairMachine(input);
      setGrant(issued.expiresAt > Date.now() ? issued : "expired");
    } catch {
      setPairFailed(true);
    }
    setPairing(false);
    refresh();
  }

  const parsed = machineLabel.safeParse(label);
  const act = (action: "test" | "reconnect" | "disconnect" | "revoke") => {
    if (machine) manage.mutate({ id: machine.id, action });
  };
  const tested = manage.variables?.action === "test" && manage.data ? manage.data.ok : null;
  return {
    step,
    goTo: (next: MachineStep) => {
      if (next === "rename") setLabel(machine?.label ?? "");
      setPairFailed(false);
      manage.reset();
      setStep(next);
    },
    label,
    setLabel,
    labelError: label && !parsed.success ? t("settings.machines.invalid") : null,
    canSave: parsed.success && parsed.data !== machine?.label,
    /** Renames the computer, or asks for a new one's code. */
    save: () => {
      if (!parsed.success || busy) return;
      if (machine) manage.mutate({ id: machine.id, action: "rename", label: parsed.data });
      else void pair({ label: parsed.data });
    },
    rotate: () => {
      if (machine) void pair({ id: machine.id });
    },
    act,
    busy,
    grant,
    /** What is being done now, in words. */
    doing: !manage.isPending
      ? null
      : manage.variables.action === "test"
        ? t("settings.machines.testing")
        : t("settings.machines.saving"),
    tested:
      tested === null || manage.isPending
        ? null
        : {
            ok: tested,
            words: tested ? t("settings.machines.testOk") : t("settings.machines.testFailed"),
          },
    failure: pairFailed
      ? t("settings.machines.pairFailed")
      : manage.isError
        ? t("settings.machines.failed")
        : null,
  };
}
