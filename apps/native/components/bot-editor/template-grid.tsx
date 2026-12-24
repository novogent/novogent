import type { RoleSummary } from "@novogent/api/schemas/plans";
import { profileNameFor, suggestName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Import, Link2, MessageCircle, Plus } from "lucide-react-native";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { CardGrid } from "@/components/roster/all-bots/card";
import { go } from "@/lib/go";

/** The grid's shape while the server's ready-made Bots load. */
const CARDS = Array.from({ length: 6 }, (_, index) => index);

/**
 * Where a new Bot starts: telling it what to do in its chat, a ready-made Bot, a blank one, a Bot
 * file, or a template shared by link. Each card's face is the Bot it will make: dressed for its
 * trade, in its colour. The other ways stay usable while the ready-made Bots cannot be read.
 */
export function TemplateGrid({
  roles,
  failed,
  onRetry,
  takenNames,
  takenProfiles,
  onChat,
  onPick,
  onScratch,
  onImport,
  importing,
  owner = true,
}: {
  /** The ready-made Bots; undefined while they load. */
  roles: readonly RoleSummary[] | undefined;
  failed: boolean;
  onRetry: () => void;
  takenNames: readonly string[];
  takenProfiles: readonly string[];
  /** Makes a Bot that sets itself up in its chat; onboarding's main Bot has no such way. */
  onChat?: () => void;
  onPick: (role: RoleSummary) => void;
  onScratch: () => void;
  onImport: () => void;
  importing: boolean;
  /** Only an owner starts from a ready-made Bot, a file or a link; anyone else by chat or blank. */
  owner?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <View className="gap-4">
      {onChat ? (
        <Pressable
          testID="by-chat"
          accessibilityLabel={`${t("botEditor.byChat")}, ${t("botEditor.byChatHint")}`}
          onPress={onChat}
          className="flex-row items-center gap-3.5 rounded-3xl bg-elevated p-4 shadow-card"
        >
          <View className="size-12 items-center justify-center rounded-full bg-accent">
            <Icon icon={MessageCircle} size={22} tone="accent-ink" />
          </View>
          <View className="flex-1">
            <Text size="subhead" strong>
              {t("botEditor.byChat")}
            </Text>
            <Text size="footnote" tone="ink-2">
              {t("botEditor.byChatHint")}
            </Text>
          </View>
        </Pressable>
      ) : null}

      {!owner ? null : failed ? (
        <LoadError message={t("botEditor.readyFailed")} onRetry={onRetry} />
      ) : roles === undefined ? (
        <View
          accessible
          accessibilityLabel={t("common.loading")}
          accessibilityState={{ busy: true }}
        >
          <CardGrid>
            {CARDS.map((card) => (
              <View key={card} className="h-35 gap-2.5 rounded-3xl bg-elevated p-4 shadow-card">
                <View className="size-14 rounded-full bg-fill-2" />
                <View className="mt-1 h-3 w-1/2 rounded-full bg-fill-2" />
                <View className="h-2.5 w-4/5 rounded-full bg-fill-1" />
              </View>
            ))}
          </CardGrid>
        </View>
      ) : (
        <CardGrid>
          {roles.map((role) => (
            <Pressable
              key={role.id}
              fill
              testID={`role-${role.id}`}
              accessibilityLabel={`${role.title}, ${role.promise}`}
              onPress={() => onPick(role)}
              className="rounded-3xl bg-elevated p-4 shadow-card"
            >
              <BotFace
                botId={profileNameFor(suggestName(role.names, takenNames), takenProfiles)}
                hue={role.hue}
                size={56}
                look={{ ...role.look, color: null }}
              />
              <Text size="subhead" strong className="mt-3">
                {role.title}
              </Text>
              <Text size="footnote" tone="ink-2">
                {role.promise}
              </Text>
            </Pressable>
          ))}
        </CardGrid>
      )}

      <ListGroup>
        <Row
          testID="from-scratch"
          leading={<Tile icon={Plus} />}
          title={t("botEditor.scratch")}
          subtitle={t("botEditor.scratchHint")}
          opens
          onPress={onScratch}
        />
        {owner ? (
          <>
            <Row
              testID="import-bot"
              leading={<Tile icon={Import} />}
              title={t("botEditor.import")}
              subtitle={t("botEditor.importHint")}
              disabled={importing}
              onPress={onImport}
            />
            <Row
              testID="from-link"
              leading={<Tile icon={Link2} />}
              title={t("botEditor.fromLink.entry")}
              opens
              onPress={() => go("/bots/from-link")}
            />
          </>
        ) : null}
      </ListGroup>
    </View>
  );
}
