import type { AppAskState, AppSummary } from "@novogent/api/schemas/apps";
import { centsFrom, dollarsText } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Coins, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { useMoney } from "@/components/company/budget";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { client, orpc } from "@/utils/orpc";

/** What the app's page spent on a model today, and its daily limits, which an owner changes. */
export function AppAsking({ app }: { app: AppSummary }) {
  const { t } = useTranslation();
  const money = useMoney();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const [open, setOpen] = useState(false);
  const state = useQuery({
    ...orpc.apps.asking.queryOptions({ input: { name: app.name } }),
    meta: { ownErrorState: true },
  });
  if (!state.data) return null;
  const { personCents, appCents, today } = state.data;
  const limits = {
    id: "app-ask-limits",
    icon: (
      <Tile>
        <Coins />
      </Tile>
    ),
    title: t("apps.asking.limits"),
    subtitle: t("apps.asking.limitsAre", { person: money(personCents), app: money(appCents) }),
  };
  return (
    <>
      <ListGroup title={t("apps.asking.title")} footer={t("apps.asking.note")}>
        <Row
          id="app-ask-today"
          icon={
            <Tile>
              <Sparkles />
            </Tile>
          }
          title={t("apps.asking.today")}
          subtitle={t("apps.asking.calls", { count: today.calls })}
          detail={money(today.cost * 100)}
        />
        {owner ? (
          <ButtonRow {...limits} chevron onClick={() => setOpen(true)} />
        ) : (
          <Row {...limits} />
        )}
      </ListGroup>
      {owner && open ? (
        <LimitsSheet app={app} state={state.data} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

function LimitsSheet({
  app,
  state,
  onClose,
}: {
  app: AppSummary;
  state: AppAskState;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [person, setPerson] = useState(dollarsText(state.personCents));
  const [all, setAll] = useState(dollarsText(state.appCents));
  const personCents = centsFrom(person);
  const appCents = centsFrom(all);
  const save = useMutation({
    mutationFn: (next: { personCents: number; appCents: number }) =>
      client.apps.setAskLimits({ name: app.name, ...next }),
    onSuccess: (next) => {
      queryClient.setQueryData(orpc.apps.asking.queryKey({ input: { name: app.name } }), next);
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      onClose();
    },
    onError: () => toast.error(t("apps.asking.saveFailed")),
  });
  const ok = personCents !== null && appCents !== null;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ok && !save.isPending) save.mutate({ personCents, appCents });
  };
  const field = (name: "person" | "app", value: string, set: (value: string) => void) => (
    <Field label={t(`apps.asking.field.${name}`)}>
      {({ id, describedBy }) => (
        <Input
          id={id}
          aria-describedby={describedBy}
          name={name}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          aria-invalid={centsFrom(value) === null || undefined}
          onChange={(event) => set(event.target.value)}
        />
      )}
    </Field>
  );
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("apps.asking.sheetTitle", { app: app.title })}
      description={t("apps.asking.sheetIntro")}
    >
      <form onSubmit={submit} data-app-ask-limits={app.name} className="flex flex-col gap-4 pt-1">
        {field("person", person, setPerson)}
        {field("app", all, setAll)}
        <Button type="submit" variant="primary" disabled={!ok} busy={save.isPending}>
          {t("apps.asking.save")}
        </Button>
      </form>
    </Sheet>
  );
}
