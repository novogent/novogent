import type { HermesSettingView, SettingHeld } from "@novogent/api/schemas/hermes-settings";
import { heldPage } from "@novogent/core";
import { useSettingForm, useSettingSearch, useValueWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Select } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { TriangleAlert } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { go, type Path } from "@/lib/go";

import { useSaveSetting } from "./save";

/** Every other setting of Hermes, found by its words and shown with Hermes's own name for it. */
export function AdvancedSettings({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const valueWords = useValueWords();
  const { typed, setTyped, asked, list, settings, found } = useSettingSearch(botId);
  const [picked, setPicked] = useState<HermesSettingView | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <View className="gap-3">
      <View className="gap-1 px-1">
        <Text size="footnote" tone="ink-2" strong accessibilityRole="header">
          {t("botSettings.advanced.title")}
        </Text>
        <Text size="footnote" tone="ink-2">
          {t("botSettings.advanced.note")}
        </Text>
      </View>
      <SearchField label={t("botSettings.advanced.search")} value={typed} onChange={setTyped} />
      {!asked ? null : list.isPending ? (
        <ListSkeleton />
      ) : list.isError ? (
        <LoadError message={t("botSettings.advanced.failed")} onRetry={() => void list.refetch()} />
      ) : found === 0 ? (
        <Text size="subhead" tone="ink-2" accessibilityLiveRegion="polite" className="px-1">
          {t("botSettings.advanced.none")}
        </Text>
      ) : (
        <ListGroup
          footer={
            found > settings.length ? t("botSettings.advanced.more", { count: found }) : undefined
          }
        >
          {settings.map((setting) => (
            <Row
              key={setting.key}
              testID={`setting-${setting.key}`}
              title={setting.description || setting.key}
              subtitle={setting.key}
              detail={valueWords.row(setting)}
              opens
              onPress={() => {
                setPicked(setting);
                setOpen(true);
              }}
            />
          ))}
        </ListGroup>
      )}
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={picked?.description || picked?.key || t("botSettings.advanced.title")}
      >
        {picked ? (
          <View className="gap-5 px-5 pb-2">
            <Text size="footnote" tone="ink-2" selectable>
              {picked.key}
            </Text>
            {picked.held ? (
              <HeldNote botId={botId} held={picked.held} onLeave={() => setOpen(false)} />
            ) : (
              <SettingForm
                key={picked.key}
                botId={botId}
                setting={picked}
                onSaved={() => setOpen(false)}
              />
            )}
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

/** Why a setting is not changed here, and the way to where it is. */
function HeldNote({
  botId,
  held,
  onLeave,
}: {
  botId: string;
  held: SettingHeld;
  onLeave: () => void;
}) {
  const { t } = useTranslation();
  const page = heldPage(held);
  return (
    <>
      <Text size="subhead" tone="ink-2">
        {held.by === "guard"
          ? t(`botSettings.advanced.guard.${held.guard}`)
          : t(`botSettings.advanced.held.${held.by}`)}
      </Text>
      {page ? (
        <Button
          testID="open-page"
          size="lg"
          onPress={() => {
            onLeave();
            go(page.replace("$botId", botId) as Path);
          }}
        >
          {t("botSettings.advanced.openPage")}
        </Button>
      ) : null}
    </>
  );
}

function SettingForm({
  botId,
  setting,
  onSaved,
}: {
  botId: string;
  setting: HermesSettingView;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const form = useSettingForm(useSaveSetting(botId), setting, onSaved);
  const { typed, setTyped, choices, busy, reset } = form;
  const label = t("botSettings.advanced.value");
  return (
    <>
      {setting.type === "boolean" ? (
        <Segmented
          legend={label}
          value={typed}
          options={[
            { value: "true", label: t("botSettings.advanced.on") },
            { value: "false", label: t("botSettings.advanced.off") },
          ]}
          onChange={setTyped}
        />
      ) : choices ? (
        <Select
          testID="setting-value"
          label={label}
          value={typed}
          options={choices}
          onChange={setTyped}
        />
      ) : (
        <Field
          testID="setting-value"
          label={label}
          hint={form.hint}
          error={form.error ?? undefined}
          multiline={setting.type === "list"}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          maxLength={setting.type === "list" ? undefined : 4000}
          keyboardType={setting.type === "number" ? "numbers-and-punctuation" : "default"}
          value={typed}
          onChangeText={setTyped}
        />
      )}
      <Text size="footnote" tone="ink-2">
        {form.standard}
      </Text>
      {form.failure ? (
        <Notice tone="danger" icon={TriangleAlert}>
          {form.failure}
        </Notice>
      ) : null}
      <View className="gap-2">
        <Button testID="setting-save" variant="primary" size="lg" busy={busy} onPress={form.submit}>
          {t("botSettings.advanced.save")}
        </Button>
        {reset ? (
          <Button variant="quiet" size="lg" disabled={busy} onPress={reset}>
            {t("botSettings.reset")}
          </Button>
        ) : null}
      </View>
    </>
  );
}
