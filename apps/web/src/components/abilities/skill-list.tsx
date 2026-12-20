import type { Skill } from "@novogent/api/schemas/abilities";
import { countUsed, groupSkills, readableName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Input } from "@novogent/ui/components/field";
import { Switch } from "@novogent/ui/components/switch";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight, PenLine, Plus, Search } from "lucide-react";
import { useState } from "react";

import { failureOf, LoadProblem } from "@/components/memory/load-state";
import { ButtonRow, ListGroup, Tile } from "@/components/settings/list";
import { ListSkeleton } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

import { SkillChanges } from "./skill-changes";
import { SkillFormSheet } from "./skill-form-sheet";
import { SkillHubSheet } from "./skill-hub-sheet";
import { useSwitching } from "./use-switching";

/** From this many, the know-how list gets a search field. */
const SEARCH_FROM = 8;

/** The Bot's know-how by where it came from, each on or off, and the ways to get more. */
export function SkillList({ botId, name }: { botId: string; name: string }) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState("");
  const [hubOpen, setHubOpen] = useState(false);
  const [writing, setWriting] = useState(false);
  const input = { botId };
  const skills = useQuery({
    ...orpc.abilities.skills.queryOptions({ input }),
    meta: { ownErrorState: true },
  });
  const switching = useSwitching<Skill>({
    queryKey: orpc.abilities.skills.queryKey({ input }),
    send: ({ name: target, use }) => client.abilities.setSkill({ botId, name: target, use }),
    failed: (skill) => t("abilities.skills.changeFailed", { title: readableName(skill.name) }),
    retry: t("common.retry"),
  });

  return (
    <section aria-labelledby="skills-title" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 id="skills-title" className="text-title">
          {t("abilities.skills.title")}
        </h2>
        {skills.data && skills.data.length > 0 ? (
          <span className="shrink-0 text-footnote text-ink-2 tabular-nums">
            {t("abilities.on", { count: countUsed(skills.data) })}
          </span>
        ) : null}
      </div>

      {skills.isPending ? (
        <ListSkeleton rows={4} />
      ) : skills.isError ? (
        <LoadProblem
          botId={botId}
          failure={failureOf(skills.error)}
          message={t("abilities.skills.loadFailed")}
          onRetry={() => void skills.refetch()}
        />
      ) : skills.data.length === 0 ? (
        <p className="card px-4 py-5 text-subhead text-pretty text-ink-2">
          {t("abilities.skills.empty", { name })}
        </p>
      ) : (
        <>
          {skills.data.length >= SEARCH_FROM ? (
            <div className="relative mb-4">
              <Search
                className="pointer-events-none absolute start-4 top-1/2 size-4.5 -translate-y-1/2 text-ink-3"
                aria-hidden
              />
              <label className="sr-only" htmlFor="skill-search">
                {t("abilities.skills.find")}
              </label>
              <Input
                id="skill-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("abilities.skills.find")}
                autoComplete="off"
                className="ps-11"
              />
            </div>
          ) : null}
          <SkillSections
            botId={botId}
            skills={skills.data}
            query={query}
            locale={i18n.language}
            pending={switching.pending}
            onToggle={(skill, on) =>
              void switching.change(skill, { ...skill, use: on ? "needed" : "off" })
            }
          />
        </>
      )}

      {skills.isError ? null : <SkillChanges botId={botId} name={name} />}
      {skills.isError ? null : (
        <ListGroup>
          <ButtonRow
            id="skill-write"
            icon={
              <Tile>
                <PenLine />
              </Tile>
            }
            title={t("abilities.form.new")}
            onClick={() => setWriting(true)}
          />
          <ButtonRow
            icon={
              <Tile>
                <Plus />
              </Tile>
            }
            title={t("abilities.hub.open")}
            onClick={() => setHubOpen(true)}
          />
        </ListGroup>
      )}
      <SkillFormSheet
        botId={botId}
        name={name}
        taken={skills.data?.map((skill) => skill.name)}
        open={writing}
        onOpenChange={setWriting}
      />
      <SkillHubSheet botId={botId} name={name} open={hubOpen} onOpenChange={setHubOpen} />
    </section>
  );
}

function SkillSections({
  botId,
  skills,
  query,
  locale,
  pending,
  onToggle,
}: {
  botId: string;
  skills: Skill[];
  query: string;
  locale: string;
  pending: ReadonlySet<string>;
  onToggle: (skill: Skill, on: boolean) => void;
}) {
  const { t } = useTranslation();
  const sections = groupSkills(skills, query, locale);
  if (sections.length === 0) {
    return (
      <p role="status" className="px-4 py-4 text-subhead text-ink-2">
        {t("abilities.skills.noMatch", { query: query.trim() })}
      </p>
    );
  }
  return (
    <div className="space-y-6">
      {sections.map(({ section, skills: list }) => (
        <ListGroup key={section} title={t(`abilities.skills.sections.${section}`)}>
          {list.map((skill) => {
            const title = readableName(skill.name);
            return (
              <li
                key={skill.name}
                data-origin={skill.origin}
                className="flex items-center gap-1 ps-4 pe-2 not-first:separator-t"
              >
                <Link
                  to="/bots/$botId/abilities"
                  params={{ botId }}
                  search={{ skill: skill.name }}
                  className="flex min-h-15 min-w-0 flex-1 items-center gap-2 py-2.5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-medium">{title}</span>
                    {skill.description ? (
                      <span className="block truncate text-footnote text-ink-2">
                        {skill.description}
                      </span>
                    ) : null}
                  </span>
                  {skill.use === "always" ? (
                    <span className="shrink-0 text-footnote text-ink-2">
                      {t("abilities.use.always")}
                    </span>
                  ) : null}
                  <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden />
                </Link>
                <Switch
                  checked={skill.use !== "off"}
                  label={title}
                  busy={pending.has(skill.name)}
                  onCheckedChange={(on) => onToggle(skill, on)}
                />
              </li>
            );
          })}
        </ListGroup>
      ))}
    </div>
  );
}
