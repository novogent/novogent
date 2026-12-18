import type { Skill } from "@novogent/api/schemas/abilities";
import { readableName, splitSkillDocument } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Switch } from "@novogent/ui/components/switch";
import { useQuery } from "@tanstack/react-query";

import { BotSubpage, useBotOf } from "@/components/apps/bot-subpage";
import { failureOf, LoadProblem } from "@/components/memory/load-state";
import { ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

import { useSwitching } from "./use-switching";

/** One piece of know-how: where it came from, on or off, and what it says, as plain text. */
export function SkillDetail({ botId, skillName }: { botId: string; skillName: string }) {
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  const input = { botId };
  const skills = useQuery({
    ...orpc.abilities.skills.queryOptions({ input }),
    meta: { ownErrorState: true },
  });
  const skill = skills.data?.find((s) => s.name === skillName);
  const switching = useSwitching<Skill>({
    queryKey: orpc.abilities.skills.queryKey({ input }),
    send: (target, on) => client.abilities.setSkill({ botId, name: target, on }),
    failed: (s) => t("abilities.skills.changeFailed", { title: readableName(s.name) }),
    retry: t("common.retry"),
  });
  const title = readableName(skillName);

  return (
    <BotSubpage
      botId={botId}
      title={title}
      intro={skill?.description ?? ""}
      back={{ to: "/bots/$botId/abilities", params: { botId }, search: {} }}
    >
      {skills.isPending ? (
        <ListSkeleton rows={2} />
      ) : skills.isError ? (
        <LoadProblem
          botId={botId}
          failure={failureOf(skills.error)}
          message={t("abilities.skill.loadFailed")}
          onRetry={() => void skills.refetch()}
        />
      ) : !skill ? (
        <Gone />
      ) : (
        <>
          <ListGroup footer={t(`abilities.skills.origins.${skill.origin}`, { name })}>
            <Row
              title={t("abilities.skill.useIt", { name })}
              wrap
              trailing={
                <Switch
                  checked={skill.on}
                  label={t("abilities.skill.useIt", { name })}
                  busy={switching.pending.has(skill.name)}
                  onCheckedChange={(on) => void switching.toggle(skill, on)}
                />
              }
            />
          </ListGroup>
          <SkillText botId={botId} skill={skill} name={name} />
        </>
      )}
    </BotSubpage>
  );
}

function SkillText({ botId, skill, name }: { botId: string; skill: Skill; name: string }) {
  const { t } = useTranslation();
  const content = useQuery({
    ...orpc.abilities.skill.queryOptions({ input: { botId, name: skill.name } }),
    meta: { ownErrorState: true },
  });
  const doc = content.data ? splitSkillDocument(content.data.content) : null;

  return (
    <section aria-labelledby="skill-content" className="space-y-2">
      <h2 id="skill-content" className="px-4 text-footnote font-semibold text-ink-2">
        {t("abilities.skill.content")}
      </h2>
      {content.isPending ? (
        <ListSkeleton rows={4} />
      ) : content.isError ? (
        <LoadProblem
          botId={botId}
          failure={failureOf(content.error)}
          message={t("abilities.skill.loadFailed")}
          onRetry={() => void content.refetch()}
        />
      ) : (
        // The document is shown as text, never as markup: it may hold anything a Bot wrote.
        <div
          tabIndex={0}
          className="max-h-[60dvh] overflow-y-auto rounded-xl bg-sunken px-4 py-3 text-subhead leading-relaxed whitespace-pre-wrap text-ink select-text [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {doc?.body}
        </div>
      )}
      <details className="px-2 pt-4 text-footnote text-ink-2">
        <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 font-medium text-ink-2 select-none hover:text-ink">
          {t("knowledge.details")}
        </summary>
        <ul className="mt-1 space-y-1 px-2 pb-2 [overflow-wrap:anywhere]">
          <li>{t("abilities.skill.technical", { value: skill.name })}</li>
          {skill.category ? (
            <li>{t("abilities.skill.category", { value: skill.category })}</li>
          ) : null}
          {doc?.facts.version ? (
            <li>{t("abilities.skill.version", { value: doc.facts.version })}</li>
          ) : null}
          {doc?.facts.author ? (
            <li>{t("abilities.skill.author", { value: doc.facts.author })}</li>
          ) : null}
          {doc?.facts.license ? (
            <li>{t("abilities.skill.license", { value: doc.facts.license })}</li>
          ) : null}
          <li>
            {skill.uses > 0
              ? t("abilities.skill.used", { count: skill.uses })
              : t("abilities.skill.neverUsed")}
          </li>
          {skill.locked ? <li>{t("abilities.skill.locked", { name })}</li> : null}
          <li>{t("knowledge.freshStart", { name })}</li>
          <li>{t("knowledge.profile", { profile: botId })}</li>
        </ul>
      </details>
    </section>
  );
}

function Gone() {
  const { t } = useTranslation();
  return (
    <p className="py-10 text-center text-subhead text-ink-2" role="alert">
      {t("abilities.skill.gone")}
    </p>
  );
}
