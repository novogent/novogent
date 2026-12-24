import type { TemplateSources } from "@novogent/api/schemas/templates";
import {
  useApi,
  useOpenShares,
  useTemplateShare,
  useTemplateSources,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Loaded } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { Copy, Share2 } from "lucide-react-native";
import { Share, View } from "react-native";

import { useCopy } from "@/components/chat/use-copy";
import { useSession } from "@/lib/session";

interface Bot {
  id: string;
  name: string;
}

/**
 * Shares a Bot as a template by link: the person picks its instructions, know-how and routines
 * (everything at first), creates the link and copies or sends it; the open links list below with a
 * way to stop each one.
 */
export function ShareTemplateSheet({
  open,
  onOpenChange,
  bot,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bot: Bot;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={t("botEditor.share.title", { name: bot.name })}
    >
      <View className="gap-5 px-4 pb-2">
        <Text size="subhead" tone="ink-2" className="px-1">
          {t("botEditor.share.intro", { name: bot.name })}
        </Text>
        <ShareBody bot={bot} />
      </View>
    </Sheet>
  );
}

function ShareBody({ bot }: { bot: Bot }) {
  const { t } = useTranslation();
  return (
    <Loaded
      query={useTemplateSources(bot.id)}
      failed={t("botEditor.share.loadError", { name: bot.name })}
    >
      {(sources) => <SharePicker bot={bot} sources={sources} />}
    </Loaded>
  );
}

function SharePicker({ bot, sources }: { bot: Bot; sources: TemplateSources }) {
  const { t } = useTranslation();
  const { workspace } = useSession();
  const form = useTemplateShare({
    botId: bot.id,
    sources,
    // Another Novogent reads the link, so an address of the home network is the last choice.
    origin:
      [workspace.origin, ...workspace.addresses].find((each) => each.startsWith("https:")) ??
      workspace.origin,
  });
  const { instructions, skills, routines, picked, link, busy } = form;

  return (
    <>
      <ListGroup>
        <Row
          title={t("botEditor.share.instructions")}
          subtitle={t(
            sources.instructions
              ? "botEditor.share.instructionsHint"
              : "botEditor.share.noInstructions",
            { name: bot.name },
          )}
          trailing={
            <Switch
              checked={instructions}
              disabled={!sources.instructions}
              onCheckedChange={form.setInstructions}
              label={t("botEditor.share.instructions")}
            />
          }
        />
      </ListGroup>

      <ListGroup title={t("botEditor.share.skills")}>
        {sources.skills.length === 0 ? (
          <Row title={t("botEditor.share.noSkills", { name: bot.name })} />
        ) : (
          sources.skills.map((skill) => (
            <Row
              key={skill.name}
              title={skill.name}
              subtitle={skill.description || undefined}
              trailing={
                <Switch
                  checked={skills.has(skill.name)}
                  onCheckedChange={() => form.toggleSkill(skill.name)}
                  label={skill.name}
                />
              }
            />
          ))
        )}
      </ListGroup>

      <ListGroup title={t("botEditor.share.routines")} footer={t("botEditor.share.routinesHint")}>
        {sources.routines.length === 0 ? (
          <Row title={t("botEditor.share.noRoutines", { name: bot.name })} />
        ) : (
          sources.routines.map((routine) => (
            <Row
              key={routine.id}
              title={routine.name}
              subtitle={routine.schedule ?? undefined}
              trailing={
                <Switch
                  checked={routines.has(routine.id)}
                  onCheckedChange={() => form.toggleRoutine(routine.id)}
                  label={routine.name}
                />
              }
            />
          ))
        )}
      </ListGroup>

      {link ? (
        <CreatedLink link={link} />
      ) : (
        <View className="gap-2">
          <Button
            testID="share-create"
            variant="primary"
            size="lg"
            disabled={!picked}
            busy={busy}
            onPress={form.share}
          >
            {busy ? t("botEditor.share.creating") : t("botEditor.share.create")}
          </Button>
          {picked ? null : (
            <Text size="footnote" tone="ink-2" className="text-center">
              {t("botEditor.share.pickOne")}
            </Text>
          )}
        </View>
      )}

      <OpenShares botId={bot.id} />
    </>
  );
}

function CreatedLink({ link }: { link: string }) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const { copy } = useCopy();
  const put = async () => {
    const copied = await copy(link).catch(() => false);
    tell(
      copied
        ? { tone: "success", text: t("botEditor.share.copied") }
        : { tone: "error", text: t("botEditor.share.copyFailed") },
    );
  };
  return (
    <View className="gap-2">
      <Text size="footnote" tone="ink-2" strong className="px-1">
        {t("botEditor.share.link")}
      </Text>
      <View className="rounded-xl bg-fill-1 px-4 py-3">
        <Text testID="template-link" selectable size="footnote">
          {link}
        </Text>
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Button variant="primary" icon={Copy} onPress={() => void put()}>
          {t("botEditor.share.copy")}
        </Button>
        <Button icon={Share2} onPress={() => void Share.share({ message: link }).catch(() => {})}>
          {t("phone.settings.sendLink")}
        </Button>
      </View>
      <Text size="footnote" tone="ink-2" className="px-1">
        {t("botEditor.share.linkHint")}
      </Text>
    </View>
  );
}

function OpenShares({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { shares, stopping, stop } = useOpenShares(botId);
  if (shares.length === 0) return null;
  return (
    <ListGroup title={t("botEditor.share.shared")}>
      {shares.map(({ id, parts, by }) => (
        <Row
          key={id}
          title={parts}
          subtitle={by}
          trailing={
            <Button
              size="sm"
              accessibilityLabel={`${t("botEditor.share.stop")} ${parts}`}
              disabled={stopping}
              onPress={() => stop(id)}
            >
              {t("botEditor.share.stop")}
            </Button>
          }
        />
      ))}
    </ListGroup>
  );
}
