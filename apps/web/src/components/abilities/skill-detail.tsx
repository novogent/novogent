import { writtenOut } from "@novogent/api/schemas/written-out";
import {
  skillUseSchema,
  type Skill,
  type SkillDetail as SkillDocumentRead,
} from "@novogent/api/schemas/abilities";
import { readableName, splitSkillDocument } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { PenLine, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { failureOf, LoadProblem } from "@/components/memory/load-state";
import { ButtonRow, ListGroup, Tile } from "@/components/settings/list";
import { ListSkeleton } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

import { SkillFiles } from "./skill-files";
import { SkillFormSheet } from "./skill-form-sheet";
import { SkillReadersCard } from "./skill-readers";
import { rereadSkills, useSkillUndo } from "./use-skill-undo";
import { useSwitching } from "./use-switching";

const USES = skillUseSchema.options;

/**
 * One piece of know-how: when the Bot uses it, what it says, the other Bots that use it and, for one
 * written here, the way to change or remove it.
 */
export function SkillDetail({ botId, skillName }: { botId: string; skillName: string }) {
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  const input = { botId };
  const skills = useQuery({
    ...orpc.abilities.skills.queryOptions({ input }),
    meta: { ownErrorState: true },
  });
  const skill = skills.data?.find((s) => s.name === skillName);
  const text = useQuery({
    ...orpc.abilities.skill.queryOptions({ input: { botId, name: skillName } }),
    enabled: skill !== undefined,
    meta: { ownErrorState: true },
  });
  const switching = useSwitching<Skill>({
    queryKey: orpc.abilities.skills.queryKey({ input }),
    send: ({ name: target, use }) => client.abilities.setSkill({ botId, name: target, use }),
    failed: (s) => t("abilities.skills.changeFailed", { title: readableName(s.name) }),
    retry: t("common.retry"),
  });
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const place = text.data?.place;
  // A company skill is every reader's instructions, so an owner writes it.
  const writable = place === "own" || (place === "company" && access.data?.superadmin === true);

  return (
    <BotSubpage
      botId={botId}
      title={readableName(skillName)}
      intro={writtenOut(skill?.description ?? "")}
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
          <section aria-labelledby="skill-use" className="space-y-1.5">
            <h2 id="skill-use" className="px-1 text-footnote font-medium text-ink-2">
              {t("abilities.use.title", { name })}
            </h2>
            <div className="space-y-3 card p-4">
              <Segmented
                legend={t("abilities.use.title", { name })}
                value={skill.use}
                options={USES.map((use) => ({
                  value: use,
                  label: t(`abilities.use.${use}`),
                  name: t(`abilities.use.${use}`),
                }))}
                onChange={(use) => void switching.change(skill, { ...skill, use })}
              />
              <p aria-live="polite" className="text-footnote text-pretty text-ink-2">
                {t(`abilities.use.${skill.use}Note`, { name })}
              </p>
            </div>
            <p className="px-1 text-footnote text-pretty text-ink-2">
              {t(`abilities.skills.origins.${skill.origin}`, { name })}
            </p>
          </section>
          <SkillText botId={botId} skill={skill} name={name} text={text} writable={writable} />
          {text.data ? (
            <>
              <SkillFiles botId={botId} detail={text.data} />
              <SkillReadersCard
                botId={botId}
                skillName={skill.name}
                place={text.data.place}
                version={text.data.version}
              />
            </>
          ) : null}
          {writable ? (
            <RemoveSkill botId={botId} name={name} skill={skill} company={place === "company"} />
          ) : null}
        </>
      )}
    </BotSubpage>
  );
}

function SkillText({
  botId,
  skill,
  name,
  text,
  writable,
}: {
  botId: string;
  skill: Skill;
  name: string;
  text: UseQueryResult<SkillDocumentRead>;
  writable: boolean;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const doc = text.data ? splitSkillDocument(text.data.content) : null;

  return (
    <section aria-labelledby="skill-content" className="space-y-2">
      <div className="flex min-h-11 items-center justify-between gap-3 ps-1">
        <h2 id="skill-content" className="text-footnote font-medium text-ink-2">
          {t("abilities.skill.content")}
        </h2>
        {writable ? (
          <Button
            size="sm"
            icon={<PenLine aria-hidden />}
            onClick={() => setEditing(true)}
            data-edit-skill
          >
            {t("abilities.skill.edit")}
          </Button>
        ) : null}
      </div>
      {text.isPending ? (
        <ListSkeleton rows={4} />
      ) : text.isError ? (
        <LoadProblem
          botId={botId}
          failure={failureOf(text.error)}
          message={t("abilities.skill.loadFailed")}
          onRetry={() => void text.refetch()}
        />
      ) : (
        // The document is shown as text, never as markup: it may hold anything a Bot wrote.
        <div
          tabIndex={0}
          className="max-h-[60dvh] overflow-y-auto rounded-xl bg-sunken px-4 py-3 text-subhead leading-relaxed whitespace-pre-wrap text-ink select-text [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {writtenOut(doc?.body ?? "")}
        </div>
      )}
      {text.data && doc && writable ? (
        <SkillFormSheet
          botId={botId}
          name={name}
          saved={{
            name: skill.name,
            description: text.data.description,
            body: doc.body,
            version: text.data.version,
            company: text.data.place === "company",
          }}
          open={editing}
          onOpenChange={setEditing}
        />
      ) : null}
      <details className="px-2 pt-2 text-footnote text-ink-2">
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

/** Removes the know-how at one press: the notice after it, and the list of changes, bring it back. */
function RemoveSkill({
  botId,
  name,
  skill,
  company,
}: {
  botId: string;
  name: string;
  skill: Skill;
  company: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { offer } = useSkillUndo(botId);
  const title = readableName(skill.name);
  const remove = useMutation({
    mutationFn: () => client.abilities.removeSkill({ botId, name: skill.name }),
    onSuccess: async ({ undo }) => {
      offer(
        t(company ? "abilities.skill.removedForAll" : "abilities.skill.removed", { name, title }),
        skill.name,
        undo,
      );
      await navigate({
        to: "/bots/$botId/abilities",
        params: { botId },
        search: {},
        replace: true,
      });
    },
    onError: () => toast.error(t("abilities.skill.removeFailed", { title })),
    onSettled: () => rereadSkills(queryClient),
  });
  return (
    <ListGroup footer={company ? t("abilities.skill.removeForAllNote") : undefined}>
      <ButtonRow
        id="skill-remove"
        icon={
          <Tile>
            <Trash2 />
          </Tile>
        }
        title={
          <span className="text-danger">
            {company ? t("abilities.skill.removeForAll") : t("abilities.skill.remove", { name })}
          </span>
        }
        disabled={remove.isPending}
        onClick={() => remove.mutate()}
      />
    </ListGroup>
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
