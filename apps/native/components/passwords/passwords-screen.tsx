import { useBotPasswords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { useNavigation } from "expo-router";
import { Info, Plus, ShieldCheck, TriangleAlert } from "lucide-react-native";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { useShell } from "@/components/shell/shell-context";
import { back, go } from "@/lib/go";

import { AddPasswordForm } from "./add-form";
import { BotKeys } from "./keys";
import { PasswordList } from "./password-list";
import { PasswordSources } from "./sources";

/** What a Bot signs in and pays with, the keys it holds, and with `add` the form of a new one. */
export function PasswordsScreen({ botId, add }: { botId: string; add: boolean }) {
  const { t } = useTranslation();
  const { name, others } = useBotOf(botId);
  const { roster } = useShell();
  const managed = new Set(roster.rows.filter((row) => row.can.manage).map((row) => row.id));
  const home = `/bots/${botId}/passwords` as const;
  const navigation = useNavigation();
  const passwords = useBotPasswords({
    botId,
    name,
    others,
    // The person may have left while it was being saved.
    onSaved: () => {
      if (navigation.isFocused()) back(home);
    },
  });
  const { overview, failure } = passwords;

  const body = () => {
    if (overview.isPending) return <ListSkeleton rows={3} />;
    if (overview.isError)
      return (
        <LoadError
          art={<BotFace botId={botId} size={48} state="offline" />}
          message={t("passwords.loadError")}
          onRetry={() => void overview.refetch()}
        />
      );
    if (!overview.data.available) return <Notice icon={Info}>{t("passwords.unavailable")}</Notice>;
    const { items, sources } = overview.data;

    if (add)
      return (
        <>
          <AddPasswordForm
            name={name}
            others={others.filter((bot) => managed.has(bot.id))}
            saving={passwords.saving}
            onSave={passwords.save}
            onCancel={() => back(home)}
          />
          {failure ? (
            <Notice tone="danger" icon={TriangleAlert}>
              {failure}
            </Notice>
          ) : null}
        </>
      );

    return (
      <>
        <Button
          testID="password-add"
          variant="primary"
          size="lg"
          icon={Plus}
          onPress={() => go(`${home}?add=true`)}
        >
          {t("passwords.add")}
        </Button>
        {items.length === 0 ? (
          <EmptyState title={t("passwords.empty", { name })} />
        ) : (
          <PasswordList
            items={items}
            sourceNames={Object.fromEntries(sources.map((s) => [s.name, s.displayName]))}
            removing={passwords.removing}
            onRemove={passwords.remove}
          />
        )}
        <PasswordSources
          name={name}
          sources={roster.canMake ? sources : []}
          busy={passwords.busySource}
          onEnable={passwords.enableSource}
          onLock={passwords.lockSource}
          onUnlock={passwords.unlockSource}
        />
      </>
    );
  };

  return (
    <BotSubpage
      botId={botId}
      title={add ? t("passwords.form.title", { name }) : t("passwords.title")}
      intro={t("passwords.intro", { name })}
      home={add ? home : undefined}
    >
      <View accessible className="flex-row items-start gap-2 px-1">
        <Icon icon={ShieldCheck} size={16} tone="success" />
        <Text size="footnote" tone="ink-2" className="flex-1">
          {t("passwords.privacy", { name })}
        </Text>
      </View>
      {body()}
      {add ? null : <BotKeys botId={botId} name={name} />}
    </BotSubpage>
  );
}
