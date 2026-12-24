import { usePasswordForm } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { LockKeyhole } from "lucide-react";

import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { ListSkeleton } from "@/components/states";

import { authCalls, useNewSignIn } from "./queries";

/** The password: changed when the account has one, set as the fallback when it has none. */
export function PasswordSection({ email }: { email: string }) {
  const { t } = useTranslation();
  const newSignIn = useNewSignIn();
  const form = usePasswordForm(authCalls, (kind) => {
    if (kind === "changed") void newSignIn();
  });

  if (form.pending) return <ListSkeleton label={t("common.loading")} rows={1} />;

  return (
    <div className="space-y-3">
      <ListGroup title={t("security.password.title")} footer={t("security.password.footer")}>
        <Row
          icon={
            <Tile>
              <LockKeyhole />
            </Tile>
          }
          title={t("security.password.title")}
          detail={form.has ? t("security.password.isSet") : t("security.password.none")}
        />
        {form.open ? null : (
          <ButtonRow
            id="password-open"
            onClick={form.show}
            title={form.has ? t("security.password.change") : t("security.password.setUp")}
            chevron
          />
        )}
      </ListGroup>
      {form.saved ? (
        <p role="status" className="px-4 text-footnote text-ink-2">
          {t(form.saved === "changed" ? "security.password.changed" : "security.password.saved")}
        </p>
      ) : null}
      {form.open ? (
        <form
          className="space-y-3 card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            form.submit();
          }}
        >
          <input
            type="email"
            name="username"
            autoComplete="username"
            value={email}
            readOnly
            hidden
          />
          {form.has ? (
            <Field label={t("security.password.current")} error={form.currentProblem}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  name="current-password"
                  type="password"
                  autoComplete="current-password"
                  value={form.current}
                  onChange={(event) => form.setCurrent(event.target.value)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                />
              )}
            </Field>
          ) : null}
          <Field label={t("security.password.new")} error={form.nextProblem}>
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                name="new-password"
                type="password"
                autoComplete="new-password"
                value={form.next}
                onChange={(event) => form.setNext(event.target.value)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
              />
            )}
          </Field>
          <Button
            variant="primary"
            size="lg"
            type="submit"
            disabled={!form.ready}
            busy={form.saving}
          >
            {form.saving ? t("security.password.saving") : t("security.password.save")}
          </Button>
          <Button size="lg" onClick={form.close}>
            {t("security.password.cancel")}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
