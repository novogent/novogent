import type { AppAskState, AppSummary } from "@novogent/api/schemas/apps";
import { useAppAsking, useAskLimitsForm } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Coins, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { useMoney } from "@/components/company/budget";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";

/** What the app's page spent on a model today, and its daily limits, which an owner changes. */
export function AppAsking({ app }: { app: AppSummary }) {
  const { t } = useTranslation();
  const money = useMoney();
  const { state, owner } = useAppAsking(app.name);
  const [open, setOpen] = useState(false);
  if (!state) return null;
  const { personCents, appCents, today } = state;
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
        <LimitsSheet app={app} state={state} onClose={() => setOpen(false)} />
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
  const form = useAskLimitsForm(app.name, state, onClose);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    form.save();
  };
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
        {form.fields.map(({ name, value, set, wrong }) => (
          <Field key={name} label={t(`apps.asking.field.${name}`)}>
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                name={name}
                inputMode="decimal"
                autoComplete="off"
                value={value}
                aria-invalid={wrong || undefined}
                onChange={(event) => set(event.target.value)}
              />
            )}
          </Field>
        ))}
        <Button type="submit" variant="primary" disabled={!form.ok} busy={form.busy}>
          {t("apps.asking.save")}
        </Button>
      </form>
    </Sheet>
  );
}
