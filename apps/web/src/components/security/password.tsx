import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LockKeyhole } from "lucide-react";
import { useState } from "react";

import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { ListSkeleton } from "@/components/states";
import { authClient } from "@/lib/auth-client";
import { errorKey } from "@novogent/core/queries";

import { AUTH_KEY, AuthRefusal, setFallbackPassword, unwrap, useHasPassword } from "./queries";

const MIN_LENGTH = 8;

/** The password: changed when the account has one, set as the fallback when it has none. */
export function PasswordSection({ email }: { email: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const hasPassword = useHasPassword();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [saved, setSaved] = useState<"set" | "changed" | null>(null);

  const save = useMutation({
    mutationFn: () =>
      hasPassword.data
        ? // Whoever knew the old password may still be signed in somewhere.
          unwrap(
            authClient.changePassword({
              currentPassword: current,
              newPassword: next,
              revokeOtherSessions: true,
            }),
          )
        : setFallbackPassword(next),
    onSuccess: async () => {
      setOpen(false);
      setCurrent("");
      setNext("");
      setSaved(hasPassword.data ? "changed" : "set");
      await queryClient.invalidateQueries({ queryKey: AUTH_KEY });
    },
  });

  if (hasPassword.isPending) return <ListSkeleton label={t("common.loading")} rows={1} />;
  const has = hasPassword.data === true;
  const tooShort = next.length > 0 && next.length < MIN_LENGTH;
  const refusal =
    save.error instanceof AuthRefusal
      ? t(errorKey(save.error.code))
      : save.error
        ? t("errors.unknown")
        : null;
  const wrongCurrent = save.error instanceof AuthRefusal && save.error.code === "INVALID_PASSWORD";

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
          detail={has ? t("security.password.isSet") : t("security.password.none")}
        />
        {open ? null : (
          <ButtonRow
            id="password-open"
            onClick={() => {
              setSaved(null);
              save.reset();
              setOpen(true);
            }}
            title={has ? t("security.password.change") : t("security.password.setUp")}
            chevron
          />
        )}
      </ListGroup>
      {saved ? (
        <p role="status" className="px-4 text-footnote text-ink-2">
          {t(saved === "changed" ? "security.password.changed" : "security.password.saved")}
        </p>
      ) : null}
      {open ? (
        <form
          className="space-y-3 card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (next.length >= MIN_LENGTH && (!has || current)) save.mutate();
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
          {has ? (
            <Field label={t("security.password.current")} error={wrongCurrent ? refusal : null}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  name="current-password"
                  type="password"
                  autoComplete="current-password"
                  value={current}
                  onChange={(event) => setCurrent(event.target.value)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                />
              )}
            </Field>
          ) : null}
          <Field
            label={t("security.password.new")}
            error={tooShort ? t("auth.shortPassword") : wrongCurrent ? null : refusal}
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                name="new-password"
                type="password"
                autoComplete="new-password"
                value={next}
                onChange={(event) => setNext(event.target.value)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
              />
            )}
          </Field>
          <Button
            variant="primary"
            size="lg"
            type="submit"
            disabled={next.length < MIN_LENGTH || (has && !current)}
            busy={save.isPending}
          >
            {save.isPending ? t("security.password.saving") : t("security.password.save")}
          </Button>
          <Button
            size="lg"
            onClick={() => {
              setOpen(false);
              setCurrent("");
              setNext("");
            }}
          >
            {t("security.password.cancel")}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
