import type { SkillPlace, SkillReader, SkillReaders } from "@novogent/api/schemas/abilities";
import { readableName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Switch } from "@novogent/ui/components/switch";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useBotOf } from "@/components/connections/bot-subpage";
import { useBotMachines } from "@/components/roster/machines";
import { BotFace } from "@/components/bot-face";
import { failureOf, LoadProblem } from "@/components/memory/load-state";
import { ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton } from "@/components/states";
import { changeCached } from "@novogent/core/queries";
import { client, orpc } from "@/utils/orpc";

import { rereadSkills } from "./use-skill-undo";

/** What a switch here changes: one Bot's use of the know-how, or that of the Bots made later. */
type Change = { botId: string; on: boolean } | { newBots: boolean };

const applied = (readers: SkillReaders, change: Change): SkillReaders =>
  "newBots" in change
    ? { ...readers, newBots: change.newBots }
    : {
        ...readers,
        bots: readers.bots.map((bot) =>
          bot.id === change.botId ? { ...bot, use: change.on ? "needed" : "off" } : bot,
        ),
      };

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
  const queryClient = useQueryClient();
  const { others } = useBotOf(botId);
  const machines = useBotMachines();
  const title = readableName(skillName);
  const options = orpc.abilities.skillReaders.queryOptions({ input: { botId, name: skillName } });
  const readers = useQuery({ ...options, meta: { ownErrorState: true } });
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const change = useMutation({
    scope: { id: "skill-readers" },
    mutationFn: async (next: Change) => {
      if ("newBots" in next)
        await client.abilities.setSkillForNewBots({ botId, name: skillName, on: next.newBots });
      else if (next.on)
        await client.abilities.shareSkill({ botId, name: skillName, version, with: [next.botId] });
      else await client.abilities.setSkill({ botId: next.botId, name: skillName, use: "off" });
    },
    onMutate: (next) =>
      changeCached<SkillReaders | null>(queryClient, options.queryKey, (data) =>
        data ? applied(data, next) : data,
      ),
    onError: (error) => {
      toast.error(
        error instanceof ORPCError && error.code === "SKILL_TAKEN"
          ? t("abilities.readers.taken", { title })
          : t("abilities.skills.changeFailed", { title }),
      );
    },
    // The last of several quick changes reads the result of them all.
    onSettled: () =>
      queryClient.isMutating({ mutationKey: ["skill-readers"] }) > 1
        ? undefined
        : rereadSkills(queryClient),
    mutationKey: ["skill-readers"],
  });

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
  if (!readers.data || (readers.data.bots.length === 0 && place !== "company")) return null;

  // Giving an installed one to more Bots is the owner's, as installing it is.
  const owner = access.data?.superadmin === true;
  const ownerOnly = place === "installed" && !owner;
  const words = (bot: SkillReader) =>
    bot.state === "localOnly"
      ? t("abilities.readers.localOnly")
      : bot.state === "pending"
        ? t("abilities.readers.pending")
        : bot.other
          ? t("abilities.readers.other")
          : bot.use === "always"
            ? t("abilities.use.always")
            : undefined;

  return (
    <ListGroup
      title={t("abilities.readers.title")}
      footer={
        ownerOnly
          ? t("abilities.readers.ownerOnly")
          : place !== "company"
            ? t("abilities.readers.own")
            : t(owner ? "abilities.readers.shared" : "abilities.readers.sharedByOwner")
      }
    >
      {readers.data.bots.map((reader) => {
        const bot = others.find((each) => each.id === reader.id);
        const machine = machines.get(reader.id);
        const botName = machine?.botName ?? bot?.name ?? reader.id;
        return (
          <Row
            key={reader.id}
            icon={
              <span data-tile className="flex-none">
                <BotFace botId={reader.id} hue={hueForBot(bot ?? { id: reader.id })} size={32} />
              </span>
            }
            title={bot?.name ?? reader.id}
            detail={[machine?.label, words(reader)].filter(Boolean).join(" · ") || undefined}
            trailing={
              reader.other || reader.state === "localOnly" ? undefined : (
                <span data-reader={reader.id}>
                  <Switch
                    checked={reader.use !== "off"}
                    label={t("abilities.readers.uses", { name: botName, title })}
                    disabled={(ownerOnly || reader.state === "pending") && reader.use === "off"}
                    onCheckedChange={(on) => change.mutate({ botId: reader.id, on })}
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
                onCheckedChange={(on) => change.mutate({ newBots: on })}
              />
            </span>
          }
        />
      ) : null}
    </ListGroup>
  );
}
