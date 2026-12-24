import type { AppAskState, AppSummary } from "@novogent/api/schemas/apps";
import { useAppAsking, useAskLimitsForm } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { Coins, Sparkles } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { useMoney } from "@/components/company/budget";

/** What the app's page spent on a model today, and its daily limits, which an owner changes. */
export function AppAsking({ app }: { app: AppSummary }) {
  const { t } = useTranslation();
  const money = useMoney();
  const { state, owner } = useAppAsking(app.name);
  const [open, setOpen] = useState(false);
  // Each opening writes from the limits as they stand then.
  const [round, setRound] = useState(0);
  if (!state) return null;
  const { personCents, appCents, today } = state;
  return (
    <>
      <ListGroup title={t("apps.asking.title")} footer={t("apps.asking.note")}>
        <Row
          testID="app-ask-today"
          leading={<Tile icon={Sparkles} />}
          title={t("apps.asking.today")}
          subtitle={t("apps.asking.calls", { count: today.calls })}
          detail={money(today.cost * 100)}
        />
        <Row
          testID="app-ask-limits"
          leading={<Tile icon={Coins} />}
          title={t("apps.asking.limits")}
          subtitle={t("apps.asking.limitsAre", {
            person: money(personCents),
            app: money(appCents),
          })}
          opens={owner}
          onPress={
            owner
              ? () => {
                  setRound(round + 1);
                  setOpen(true);
                }
              : undefined
          }
        />
      </ListGroup>
      {owner ? (
        <LimitsSheet
          key={round}
          app={app}
          state={state}
          open={open}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function LimitsSheet({
  app,
  state,
  open,
  onClose,
}: {
  app: AppSummary;
  state: AppAskState;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const form = useAskLimitsForm(app.name, state, onClose);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("apps.asking.sheetTitle", { app: app.title })}
      footer={
        <Button
          testID="app-ask-save"
          variant="primary"
          size="lg"
          disabled={!form.ok}
          busy={form.busy}
          onPress={form.save}
        >
          {t("apps.asking.save")}
        </Button>
      }
    >
      <View className="gap-4 px-5">
        <Text size="subhead" tone="ink-2">
          {t("apps.asking.sheetIntro")}
        </Text>
        {form.fields.map(({ name, value, set }) => (
          <Field
            key={name}
            testID={`app-ask-${name}`}
            label={t(`apps.asking.field.${name}`)}
            value={value}
            onChangeText={set}
            keyboardType="decimal-pad"
            autoComplete="off"
          />
        ))}
      </View>
    </Sheet>
  );
}
