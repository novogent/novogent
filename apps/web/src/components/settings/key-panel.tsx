import type { KeyOption } from "@novogent/api/schemas/accounts";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

import { orpc } from "@/utils/orpc";

import { hostOf } from "./format";
import { useModelHome } from "./model-home";

/**
 * The person's own API key for a service, pasted into a masked field. It goes to Hermes through
 * the server, which tries it first; it is never shown again. A service that has a key already gets
 * this one beside it. With one service there is nothing to pick; `notHere` names the services
 * Hermes knows that cannot be set up here.
 */
export function KeyPanel({
  ways,
  notHere = [],
  onConnected,
}: {
  ways: KeyOption[];
  notHere?: string[];
  onConnected: (name: string, verified: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const { home } = useModelHome();
  const [key, setKey] = useState(ways[0]?.key ?? "");
  const [value, setValue] = useState("");
  const [reveal, setReveal] = useState(false);
  const way = ways.find((w) => w.key === key);

  const save = useMutation(
    orpc.accounts.addKey.mutationOptions({
      gcTime: 0,
      onSuccess: (result) => {
        setValue("");
        onConnected(way?.name ?? "", result.verified);
      },
    }),
  );
  const refusal =
    save.error instanceof ORPCError
      ? save.error.code === "KEY_REJECTED"
        ? t("accounts.key.rejected")
        : save.error.code === "KEY_UNKNOWN"
          ? t("accounts.key.unknown")
          : t("accounts.failed")
      : save.error
        ? t("accounts.failed")
        : null;

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim() && way) save.mutate({ home, service: way.service, value: value.trim() });
      }}
    >
      {ways.length > 1 ? (
        <div className="space-y-2">
          <label
            htmlFor="key-service"
            className="block px-4 text-footnote font-semibold text-ink-2"
          >
            {t("accounts.key.service")}
          </label>
          <Select
            id="key-service"
            name="service"
            value={key}
            options={ways.map((w) => ({ value: w.key, label: w.name }))}
            onValueChange={(next) => {
              setKey(next);
              save.reset();
            }}
          />
        </div>
      ) : null}
      <Field
        label={t("accounts.key.label", { name: way?.name ?? "" })}
        error={refusal}
        hint={
          way?.keysUrl ? (
            <a
              href={way.keysUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-line-strong underline-offset-2 hover:text-ink"
            >
              {t("accounts.key.getAt", { host: hostOf(way.keysUrl) })}
            </a>
          ) : (
            t("accounts.key.privacy")
          )
        }
      >
        {({ id, describedBy, invalid }) => (
          <div className="relative">
            <Input
              id={id}
              type={reveal ? "text" : "password"}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder={t("accounts.key.placeholder")}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="pe-12 font-mono"
            />
            <IconButton
              onClick={() => setReveal((r) => !r)}
              label={reveal ? t("accounts.key.hide") : t("accounts.key.show")}
              className="absolute top-0.5 end-0.5"
            >
              {reveal ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            </IconButton>
          </div>
        )}
      </Field>
      {way?.keysUrl ? (
        <p className="px-4 text-footnote text-ink-2">{t("accounts.key.privacy")}</p>
      ) : null}
      <Button
        variant="primary"
        size="lg"
        type="submit"
        disabled={!value.trim()}
        busy={save.isPending}
      >
        {save.isPending
          ? t("accounts.key.checking")
          : way?.connected
            ? t("accounts.service.addKey")
            : t("accounts.key.connect")}
      </Button>
      {notHere.length > 0 ? (
        <p className="px-4 text-footnote text-pretty text-ink-2">
          {t("accounts.ways.notHere", { names: joinList(notHere, i18n.language) })}
        </p>
      ) : null}
    </form>
  );
}
