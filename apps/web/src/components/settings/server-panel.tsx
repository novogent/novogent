import { prettyModel } from "@novogent/core";
import { useModelServer } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Lock } from "lucide-react";

import { useModelHome } from "./model-home";

/**
 * A model server on the company's network or online (Ollama, LM Studio, any OpenAI-compatible
 * API): the address, a key when it needs one, then the model to start with. Hermes does the
 * looking, from its side of the network.
 */
export function ServerPanel({ onConnected }: { onConnected: (name: string) => void }) {
  const { t } = useTranslation();
  const { home } = useModelHome();
  const form = useModelServer(home, onConnected);
  const { found } = form;

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        form.submit();
      }}
    >
      <Field
        label={t("accounts.server.address")}
        hint={t("accounts.server.addressHint")}
        error={form.addressProblem}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            value={form.address}
            onChange={(event) => form.setAddress(event.target.value)}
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
      <Field label={t("accounts.server.key")} error={form.keyProblem}>
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            type="password"
            value={form.apiKey}
            onChange={(event) => form.setApiKey(event.target.value)}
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
                  checked={form.model === id}
                  onChange={() => form.setModel(id)}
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

      {form.saveProblem ? (
        <p role="alert" className="px-4 text-footnote text-danger">
          {form.saveProblem}
        </p>
      ) : null}
      <Button variant="primary" size="lg" type="submit" disabled={!form.canSubmit} busy={form.busy}>
        {form.action}
      </Button>
    </form>
  );
}
