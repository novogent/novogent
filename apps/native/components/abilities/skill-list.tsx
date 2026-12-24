import type { Skill } from "@novogent/api/schemas/abilities";
import { countUsed, groupSkills, readableName } from "@novogent/core";
import { useBotSkills } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { ListSkeleton } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { PenLine, Plus } from "lucide-react-native";
import { useState } from "react";

import { failureOf, LoadProblem } from "@/components/memory/load-state";
import { go } from "@/lib/go";

import { NothingYet, Section } from "./section";
import { SkillChanges } from "./skill-changes";
import { SkillFormSheet } from "./skill-form-sheet";
import { SkillHubSheet } from "./skill-hub-sheet";

/** From this many, the know-how list gets a search field. */
const SEARCH_FROM = 8;

/** The Bot's know-how by where it came from, each on or off, and the ways to get more. */
export function SkillList({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [hubOpen, setHubOpen] = useState(false);
  const [writing, setWriting] = useState(false);
  const { skills, pending, setUse } = useBotSkills(botId);

  return (
    <Section
      id="skills"
      title={t("abilities.skills.title")}
      count={
        skills.data && skills.data.length > 0
          ? t("abilities.on", { count: countUsed(skills.data) })
          : null
      }
    >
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
        <NothingYet>{t("abilities.skills.empty", { name })}</NothingYet>
      ) : (
        <>
          {skills.data.length >= SEARCH_FROM ? (
            <SearchField
              testID="skill-search"
              surface="ground"
              label={t("abilities.skills.find")}
              value={query}
              onChange={setQuery}
            />
          ) : null}
          <SkillSections
            botId={botId}
            skills={skills.data}
            query={query}
            pending={pending}
            onToggle={(skill, on) => setUse(skill, on ? "needed" : "off")}
          />
        </>
      )}

      {skills.isError ? null : (
        <>
          <SkillChanges botId={botId} name={name} />
          <ListGroup>
            <Row
              testID="skill-write"
              leading={<Tile icon={PenLine} />}
              title={t("abilities.form.new")}
              onPress={() => setWriting(true)}
            />
            <Row
              testID="skill-hub"
              leading={<Tile icon={Plus} />}
              title={t("abilities.hub.open")}
              onPress={() => setHubOpen(true)}
            />
          </ListGroup>
        </>
      )}
      <SkillFormSheet
        botId={botId}
        name={name}
        taken={skills.data?.map((skill) => skill.name)}
        open={writing}
        onOpenChange={setWriting}
      />
      <SkillHubSheet botId={botId} name={name} open={hubOpen} onOpenChange={setHubOpen} />
    </Section>
  );
}

function SkillSections({
  botId,
  skills,
  query,
  pending,
  onToggle,
}: {
  botId: string;
  skills: Skill[];
  query: string;
  pending: ReadonlySet<string>;
  onToggle: (skill: Skill, on: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const sections = groupSkills(skills, query, i18n.language);
  if (sections.length === 0)
    return (
      <Text size="subhead" tone="ink-2" accessibilityLiveRegion="polite" className="px-1 py-4">
        {t("abilities.skills.noMatch", { query: query.trim() })}
      </Text>
    );
  return sections.map(({ section, skills: list }) => (
    <ListGroup key={section} title={t(`abilities.skills.sections.${section}`)}>
      {list.map((skill) => {
        const title = readableName(skill.name);
        return (
          <Row
            key={skill.name}
            testID={`skill-${skill.name}`}
            title={title}
            subtitle={skill.description || undefined}
            detail={skill.use === "always" ? t("abilities.use.always") : undefined}
            opens
            onPress={() => go(`/bots/${botId}/abilities?skill=${encodeURIComponent(skill.name)}`)}
            beside={
              <Switch
                testID={`skill-switch-${skill.name}`}
                checked={skill.use !== "off"}
                label={title}
                busy={pending.has(skill.name)}
                onCheckedChange={(on) => onToggle(skill, on)}
              />
            }
          />
        );
      })}
    </ListGroup>
  ));
}
