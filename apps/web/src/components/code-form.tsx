import { useCodeStep } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Switch } from "@novogent/ui/components/switch";
import { useEffect, useRef } from "react";

type CodeStep = ReturnType<typeof useCodeStep>;

/**
 * The field for an authenticator app's code. At a sign-in (`signIn`) it also takes a backup code
 * and offers not to ask on this device again.
 */
export function CodeForm({ step, signIn = false }: { step: CodeStep; signIn?: boolean }) {
  const { t } = useTranslation();
  const { backup, busy } = step;
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), [backup]);
  return (
    <form
      noValidate
      data-code-form={backup ? "backup" : "app"}
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        step.submit();
      }}
    >
      <Field
        id="code"
        label={t(backup ? "auth.code.backupLabel" : "auth.code.label")}
        error={step.problem ? t(step.problem) : null}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            ref={input}
            id={id}
            name="code"
            value={step.typed}
            onChange={(event) => step.type(event.target.value)}
            // Read-only rather than disabled, which would drop the focus after a wrong code.
            readOnly={busy}
            autoComplete={backup ? "off" : "one-time-code"}
            inputMode={backup ? "text" : "numeric"}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={backup ? 20 : 12}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            className="h-13 text-center font-mono text-title tracking-code compact:h-11"
          />
        )}
      </Field>
      {signIn ? (
        <div className="flex items-center justify-between gap-3">
          <span aria-hidden className="text-subhead text-pretty">
            {t("auth.code.trust")}
          </span>
          <Switch
            id="trust-device"
            label={t("auth.code.trust")}
            checked={step.trust}
            onCheckedChange={step.setTrust}
          />
        </div>
      ) : null}
      <Button type="submit" variant="primary" size="lg" disabled={!step.ready} busy={busy}>
        {t(busy ? "auth.code.checking" : "auth.code.submit")}
      </Button>
      {signIn ? (
        <Button
          variant="quiet"
          name="code-kind"
          disabled={busy}
          onClick={step.swap}
          className="mx-auto flex"
        >
          {t(backup ? "auth.code.useApp" : "auth.code.useBackup")}
        </Button>
      ) : null}
    </form>
  );
}
