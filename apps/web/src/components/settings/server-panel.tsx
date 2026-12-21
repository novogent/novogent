import type { ServerFound } from "@novogent/api/schemas/accounts";
import { prettyModel } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { useState } from "react";

import { orpc } from "@/utils/orpc";

import { useModelHome } from "./model-home";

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
const keyField = (code: string) => code === "SERVER_NEEDS_KEY" || code === "SERVER_KEY_REJECTED";

/**
 * A model server on the company's network or online (Ollama, LM Studio, any OpenAI-compatible
 * API): the address, a key when it needs one, then the model to start with. Hermes does the
 * looking, from its side of the network.
 */
export function ServerPanel({ onConnected }: { onConnected: (name: string) => void }) {
  const { t } = useTranslation();
  const { home } = useModelHome();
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
  const saveFailed = save.error ? t("accounts.failed") : null;

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (found && model) {
          save.mutate({ home, baseUrl: found.baseUrl, model, apiKey: apiKey.trim() || undefined });
        } else if (address.trim()) {
          probe.mutate({ home, address: address.trim(), apiKey: apiKey.trim() || undefined });
        }
      }}
    >
      <Field
        label={t("accounts.server.address")}
        hint={t("accounts.server.addressHint")}
        error={message && code && !keyField(code) ? message : null}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            value={address}
            onChange={(event) => {
              setAddress(event.target.value);
              setFound(null);
              probe.reset();
            }}
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            className="font-mono"
          />
        )}
      </Field>
      <Field
        label={t("accounts.server.key")}
        error={message && code && keyField(code) ? message : null}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            type="password"
            value={apiKey}
            onChange={(event) => {
              setApiKey(event.target.value);
              setFound(null);
              probe.reset();
            }}
            autoComplete="off"
            spellCheck={false}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            className="font-mono"
          />
        )}
      </Field>

      {found ? (
        <fieldset className="animate-rise">
          <legend className="px-4 pb-2 text-footnote font-semibold text-ink-2">
            {t("accounts.server.pick")}
          </legend>
          <div className="max-h-64 overflow-y-auto card">
            {found.models.map((id) => (
              <label
                key={id}
                className="flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2.5 not-first:separator-t has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-focus-ring"
              >
                <input
                  type="radio"
                  name="server-model"
                  value={id}
                  checked={model === id}
                  onChange={() => setModel(id)}
                  className="size-4.5 shrink-0 accent-accent"
                />
                <span className="min-w-0 flex-1 truncate text-body">{prettyModel(id)}</span>
              </label>
            ))}
          </div>
          {found.private ? (
            <p className="mt-2 flex items-start gap-1.5 px-4 text-footnote text-ink-2">
              <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {t("accounts.server.privateLine")}
            </p>
          ) : null}
        </fieldset>
      ) : null}

      {saveFailed ? (
        <p role="alert" className="px-4 text-footnote text-danger">
          {saveFailed}
        </p>
      ) : null}
      <Button
        variant="primary"
        size="lg"
        type="submit"
        disabled={!found && !address.trim()}
        busy={probe.isPending || save.isPending}
      >
        {found
          ? save.isPending
            ? t("accounts.server.saving")
            : t("accounts.server.save", { name: found.name })
          : probe.isPending
            ? t("accounts.server.finding")
            : t("accounts.server.find")}
      </Button>
    </form>
  );
}
