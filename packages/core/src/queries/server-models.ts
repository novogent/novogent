import type { ServerFound } from "@novogent/api/schemas/accounts";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { useApi } from "./api.ts";

const PROBLEMS = {
  SERVER_ADDRESS: "accounts.server.badAddress",
  SERVER_UNREACHABLE: "accounts.server.unreachable",
  SERVER_NEEDS_KEY: "accounts.server.needsKey",
  SERVER_KEY_REJECTED: "accounts.server.keyRejected",
  SERVER_NOT_MODELS: "accounts.server.notModels",
  SERVER_NO_MODELS: "accounts.server.noModels",
} as const;

const isProblem = (code: string): code is keyof typeof PROBLEMS => Object.hasOwn(PROBLEMS, code);

/** Which field a refusal is about, so the message sits under the field that fixes it. */
const isKeyProblem = (code: string) =>
  code === "SERVER_NEEDS_KEY" || code === "SERVER_KEY_REJECTED";

/**
 * Connecting a model server on the company's network or online: the address, a key when it needs
 * one, then the model to start with. Hermes does the looking, from its side of the network. The
 * key stays out of the mutation cache.
 */
export function useModelServer(home: string, onConnected: (name: string) => void) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const [address, setAddress] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [found, setFound] = useState<ServerFound | null>(null);
  const [model, setModel] = useState("");
  const probe = useMutation(
    orpc.accounts.probeServer.mutationOptions({
      gcTime: 0,
      onSuccess: (server) => {
        setFound(server);
        setModel(server.models[0] ?? "");
      },
    }),
  );
  const save = useMutation(
    orpc.accounts.saveServer.mutationOptions({
      gcTime: 0,
      onSuccess: () => {
        if (found) onConnected(found.name);
      },
    }),
  );
  const code = probe.error instanceof ORPCError ? probe.error.code : probe.error ? "UNKNOWN" : null;
  const message = code ? (isProblem(code) ? t(PROBLEMS[code]) : t("accounts.failed")) : null;
  const typed = (set: (value: string) => void) => (value: string) => {
    set(value);
    setFound(null);
    probe.reset();
  };
  const key = apiKey.trim() || undefined;
  return {
    address,
    setAddress: typed(setAddress),
    addressProblem: code && !isKeyProblem(code) ? message : null,
    apiKey,
    setApiKey: typed(setApiKey),
    keyProblem: code && isKeyProblem(code) ? message : null,
    found,
    model,
    setModel,
    saveProblem: save.error ? t("accounts.failed") : null,
    canSubmit: found !== null || address.trim() !== "",
    busy: probe.isPending || save.isPending,
    /** Looks for the server, or connects it with the chosen model once it was found. */
    submit: () => {
      if (found && model) save.mutate({ home, baseUrl: found.baseUrl, model, apiKey: key });
      else if (address.trim()) probe.mutate({ home, address: address.trim(), apiKey: key });
    },
    action: found
      ? save.isPending
        ? t("accounts.server.saving")
        : t("accounts.server.save", { name: found.name })
      : probe.isPending
        ? t("accounts.server.finding")
        : t("accounts.server.find"),
  };
}
