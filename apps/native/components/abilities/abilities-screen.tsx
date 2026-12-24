import { useTranslation } from "@novogent/i18n";

import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";

import { PluginList } from "./plugin-list";
import { SkillDetail } from "./skill-detail";
import { SkillList } from "./skill-list";
import { ToolList } from "./tool-list";

/** What a Bot can do: its know-how, tools and plugins, each on or off; one skill when `skill` is set. */
export function AbilitiesScreen({ botId, skill }: { botId: string; skill?: string }) {
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  if (skill) return <SkillDetail botId={botId} skillName={skill} />;
  return (
    <BotSubpage
      botId={botId}
      title={t("abilities.title", { name })}
      intro={t("abilities.subtitle", { name })}
    >
      <SkillList botId={botId} name={name} />
      <ToolList botId={botId} name={name} />
      <PluginList botId={botId} name={name} />
    </BotSubpage>
  );
}
