import { AVATAR_SKINS, defaultAvatar, plainLook, wornLook } from "@novogent/avatar";
import { languages, useTranslation } from "@novogent/i18n";
import { BOT_STATES, type BotFaceState } from "@novogent/tokens";
import { BotFace } from "@novogent/ui-native/components/bot-face";
import { Button, IconButton, MainAction } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Card, ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Menu, Select } from "@novogent/ui-native/components/select";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { useToast } from "@novogent/ui-native/components/toast";
import { Redirect, router } from "expo-router";
import { Ellipsis, Info, Plus, RefreshCw, Server, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

const BOT = "ada";

/** Every shared control in one place, for the specs and for work on them; no released app has it. */
export default function Controls() {
  if (!__DEV__ && process.env.EXPO_PUBLIC_NOVOGENT_CONTROLS !== "1") return <Redirect href="/" />;
  return <Gallery />;
}

function Gallery() {
  const { t } = useTranslation();
  const toast = useToast();
  const [on, setOn] = useState(true);
  const [state, setState] = useState<BotFaceState>("idle");
  const [language, setLanguage] = useState<string | null>("tr");
  const [menu, setMenu] = useState(false);
  const look = wornLook(defaultAvatar(BOT), 265);
  return (
    <Page
      title={t("desktop.setup.title")}
      intro={t("desktop.setup.intro")}
      onBack={() => router.replace("/")}
      actions={
        <IconButton
          testID="more"
          icon={Ellipsis}
          label={t("common.search")}
          variant="raised"
          onPress={() => setMenu(true)}
        />
      }
      action={<MainAction icon={Plus}>{t("desktop.setup.connect")}</MainAction>}
    >
      <Card className="items-center gap-4 px-4 py-6">
        <BotFace botId={BOT} size={104} look={look} state={state} label={t(`botState.${state}`)} />
        <View className="flex-row flex-wrap items-center justify-center gap-3">
          {BOT_STATES.map((each) => (
            <BotFace key={each} botId={BOT} size={40} look={plainLook()} state={each} />
          ))}
        </View>
        <View className="flex-row justify-center gap-3">
          {AVATAR_SKINS.filter((_, index) => index % 60 === 0).map((skin) => (
            <BotFace key={skin} botId={BOT} size={40} look={{ ...plainLook(), skin }} />
          ))}
        </View>
        <Segmented
          legend={t("bots.filter.states")}
          value={state}
          options={(["idle", "working", "offline"] as const).map((value) => ({
            value,
            label: t(`botState.${value}`),
          }))}
          onChange={setState}
        />
      </Card>
      <Card className="gap-3 px-4 py-4">
        <Button variant="primary" size="lg" icon={RefreshCw}>
          {t("desktop.setup.retry")}
        </Button>
        <View className="flex-row flex-wrap gap-2">
          <Button testID="toast" onPress={() => toast({ text: t("phone.notFound.title") })}>
            {t("desktop.setup.another")}
          </Button>
          <Button size="sm">{t("common.back")}</Button>
          <Button variant="quiet">{t("common.close")}</Button>
          <Button busy>{t("desktop.setup.connecting")}</Button>
          <Button variant="danger">{t("common.close")}</Button>
          <Button variant="quietDanger">{t("common.close")}</Button>
          <Button disabled>{t("common.search")}</Button>
        </View>
      </Card>
      <Card className="gap-4 px-4 py-4">
        <Field
          label={t("desktop.setup.label")}
          hint={t("desktop.setup.hint")}
          placeholder={t("desktop.setup.placeholder")}
        />
        <Field label={t("desktop.setup.label")} error={t("desktop.setup.invalid")} />
        <Select
          testID="language"
          label={t("settings.language.title")}
          value={language}
          options={languages.map((code) => ({ value: code, label: code }))}
          onChange={setLanguage}
        />
      </Card>
      <ListGroup title={t("desktop.setup.label")} footer={t("desktop.setup.hint")}>
        <Row
          title={t("desktop.setup.label")}
          subtitle={t("desktop.setup.hint")}
          leading={<Tile icon={Server} />}
          trailing={
            <Switch
              testID="switch"
              checked={on}
              onCheckedChange={setOn}
              label={t("desktop.setup.label")}
            />
          }
        />
        <Row title={t("common.search")} leading={<Tile icon={Info} />} opens onPress={() => {}} />
      </ListGroup>
      <Notice icon={Info}>{t("common.loadFailed")}</Notice>
      <Notice icon={Info} tone="danger">
        {t("common.loadFailed")}
      </Notice>
      <EmptyState
        art={<BotFace botId={BOT} size={48} look={look} state="done" />}
        title={t("phone.notFound.title")}
        body={t("common.loadFailed")}
      />
      <LoadError message={t("common.loadFailed")} onRetry={() => {}} />
      <ListSkeleton />
      <Menu
        open={menu}
        onClose={() => setMenu(false)}
        title={t("desktop.setup.label")}
        actions={[
          { label: t("common.search"), icon: Info, onPress: () => {} },
          { label: t("common.close"), icon: Trash2, danger: true, onPress: () => {} },
        ]}
      />
    </Page>
  );
}
