import type { SkillPlace } from "@novogent/api/schemas/abilities";
import { readableName } from "@novogent/core";
import { useSkillReaders, useSayBot } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Switch } from "@novogent/ui/components/switch";

import { useBotOf } from "@/components/connections/bot-subpage";
import { useBotMachines } from "@/components/roster/machines";
import { BotFace } from "@/components/bot-face";
import { failureOf, LoadProblem } from "@/components/memory/load-state";
import { ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton } from "@/components/states";

/**
 * The other Bots that use this know-how, each with its switch. It stays one text: turning a Bot's
 * own on for another makes it the company's, and a change reaches every Bot that uses it.
 */
export function SkillReadersCard({
  botId,
  skillName,
  place,
  version,
}: {
  botId: string;
  skillName: string;
  place: SkillPlace;
  /** The text the page shows, so that only what was read is shared. */
  version: string;
}) {
  const { t } = useTranslation();
  const sayBot = useSayBot();
  const { others } = useBotOf(botId);
  const machines = useBotMachines();
  const title = readableName(skillName);
  const use = useSkillReaders({ botId, skillName, place, version });
  const { readers } = use;

  if (readers.isPending) return <ListSkeleton rows={2} />;
  if (readers.isError)
    return (
      <LoadProblem
        botId={botId}
        failure={failureOf(readers.error)}
        message={t("abilities.readers.loadFailed")}
        onRetry={() => void readers.refetch()}
      />
    );
  if (!readers.data || !use.shown) return null;

  return (
    <ListGroup title={t("abilities.readers.title")} footer={use.note}>
      {readers.data.bots.map((reader) => {
        const bot = others.find((each) => each.id === reader.id);
        const machine = machines.get(reader.id);
        const botName = machine?.botName ?? sayBot(bot?.name, reader.id);
        return (
          <Row
            key={reader.id}
            icon={
              <span data-tile className="flex-none">
                <BotFace botId={reader.id} hue={hueForBot(bot ?? { id: reader.id })} size={32} />
              </span>
            }
            title={sayBot(bot?.name, reader.id)}
            detail={[machine?.label, use.words(reader)].filter(Boolean).join(" · ") || undefined}
            trailing={
              !use.switchable(reader) ? undefined : (
                <span data-reader={reader.id}>
                  <Switch
                    checked={reader.use !== "off"}
                    label={t("abilities.readers.uses", { name: botName, title })}
                    disabled={use.locked(reader)}
                    onCheckedChange={(on) => use.use(reader.id, on)}
                  />
                </span>
              )
            }
          />
        );
      })}
      {place === "company" ? (
        <Row
          title={t("abilities.readers.newBots")}
          trailing={
            <span data-reader-new>
              <Switch
                checked={readers.data.newBots}
                label={t("abilities.readers.newBots")}
                onCheckedChange={use.useForNewBots}
              />
            </span>
          }
        />
      ) : null}
    </ListGroup>
  );
}
