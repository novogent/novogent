import { AuthRefusal, refusalKey, usePasskeyList, useRefreshAuth } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { KeyRound, Plus } from "lucide-react";
import { useState } from "react";

import { useFormat } from "@/components/settings/format";
import { ButtonRow, ListGroup, NoteRow, Row, Tile } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";
import { authClient } from "@/lib/auth-client";
import { PASSKEY_CANCELLED, passkeysWorkHere } from "@/lib/passkeys";

import { authCalls, unwrap } from "./queries";

/** The account's passkeys: add one on this device, or remove one while another way in remains. */
export function PasskeysSection() {
  const { t } = useTranslation();
  const format = useFormat();
  const { passkeys, keys, remove, lastWayIn } = usePasskeyList(authCalls);
  const [here] = useState(passkeysWorkHere);
  const refresh = useRefreshAuth();

  const add = useMutation({
    mutationFn: () => unwrap(authClient.passkey.addPasskey()),
    onSuccess: refresh,
  });

  if (passkeys.isPending) return <ListSkeleton label={t("common.loading")} rows={2} />;
  if (passkeys.isError)
    return (
      <LoadError
        message={t("security.loadFailed")}
        retry={t("common.retry")}
        onRetry={() => void passkeys.refetch()}
      />
    );

  const cancelled = add.error instanceof AuthRefusal && PASSKEY_CANCELLED.has(add.error.code ?? "");
  const failure =
    add.error && !cancelled
      ? refusalKey(add.error)
      : remove.error
        ? refusalKey(remove.error)
        : null;

  return (
    <div className="space-y-2">
      <ListGroup
        title={t("security.passkeys.title")}
        footer={lastWayIn ? t("security.passkeys.lastWayIn") : t("security.passkeys.footer")}
      >
        {keys.length === 0 ? <Row title={t("security.passkeys.empty")} /> : null}
        {keys.map((key) => {
          const name = key.name || t("security.passkeys.unnamed");
          return (
            <Row
              key={key.id}
              icon={
                <Tile>
                  <KeyRound />
                </Tile>
              }
              title={name}
              subtitle={
                key.createdAt
                  ? t("security.passkeys.added", { date: format.day(new Date(key.createdAt)) })
                  : undefined
              }
              trailing={
                <Button
                  size="sm"
                  data-action="remove-passkey"
                  disabled={lastWayIn || remove.isPending}
                  onClick={() => remove.mutate(key.id)}
                >
                  {t("security.passkeys.remove")}
                  <span className="sr-only"> {name}</span>
                </Button>
              }
            />
          );
        })}
        {here ? (
          <ButtonRow
            id="add-passkey"
            onClick={() => add.mutate()}
            disabled={add.isPending}
            icon={
              <Tile>
                <Plus />
              </Tile>
            }
            title={add.isPending ? t("security.passkeys.adding") : t("security.passkeys.add")}
          />
        ) : (
          <NoteRow title={t("security.passkeys.add")}>{t("security.passkeys.notHere")}</NoteRow>
        )}
      </ListGroup>
      {failure ? (
        <p role="alert" data-error={failure} className="px-4 text-footnote text-danger">
          {t(failure)}
        </p>
      ) : null}
    </div>
  );
}
