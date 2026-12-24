import {
  type Skill,
  type SkillDetail as SkillDocumentRead,
  skillUseSchema,
} from "@novogent/api/schemas/abilities";
import { writtenOut } from "@novogent/api/schemas/written-out";
import { readableName, splitSkillDocument } from "@novogent/core";
import { useRemoveSkill, useSkillPage } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Card, ListGroup, Row } from "@novogent/ui-native/components/list";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { EmptyState, ListSkeleton } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import type { UseQueryResult } from "@tanstack/react-query";
import { useNavigation } from "expo-router";
import { PenLine } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { Fold } from "@/components/computer/fold";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { failureOf, LoadProblem } from "@/components/memory/load-state";
import { back } from "@/lib/go";

import { Lines } from "./section";
import { SkillFiles } from "./skill-files";
import { SkillFormSheet } from "./skill-form-sheet";
import { SkillReadersCard } from "./skill-readers";

const USES = skillUseSchema.options;

/**
 * One piece of know-how: when the Bot uses it, what it says, the other Bots that use it and, for one
 * written here, the way to change or remove it.
 */
export function SkillDetail({ botId, skillName }: { botId: string; skillName: string }) {
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  const { skills, skill, setUse, text, company, writable } = useSkillPage(botId, skillName);

  return (
    <BotSubpage
      botId={botId}
      title={readableName(skillName)}
      intro={writtenOut(skill?.description ?? "") || undefined}
      home={`/bots/${botId}/abilities`}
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
        <EmptyState title={t("abilities.skill.gone")} />
      ) : (
        <>
          <View testID="skill-use" className="gap-1.5">
            <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
              {t("abilities.use.title", { name })}
            </Text>
            <Card className="gap-3 p-4">
              <Segmented
                legend={t("abilities.use.title", { name })}
                value={skill.use}
                options={USES.map((use) => ({ value: use, label: t(`abilities.use.${use}`) }))}
                onChange={(use) => setUse(skill, use)}
              />
              <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite">
                {t(`abilities.use.${skill.use}Note`, { name })}
              </Text>
            </Card>
            <Text size="footnote" tone="ink-2" className="px-1">
              {t(`abilities.skills.origins.${skill.origin}`, { name })}
            </Text>
          </View>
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
            <RemoveSkill botId={botId} name={name} skill={skill} company={company} />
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
  const facts = doc?.facts;

  return (
    <View className="gap-2">
      <View className="min-h-control-md flex-row items-center justify-between gap-3 px-1">
        <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="shrink">
          {t("abilities.skill.content")}
        </Text>
        {writable ? (
          <Button testID="skill-edit" size="sm" icon={PenLine} onPress={() => setEditing(true)}>
            {t("abilities.skill.edit")}
          </Button>
        ) : null}
      </View>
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
        <Card className="px-4 py-3">
          <Text testID="skill-text" size="subhead" selectable>
            {writtenOut(doc?.body ?? "")}
          </Text>
        </Card>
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
      <View className="px-1">
        <Fold title={t("knowledge.details")}>
          <Lines
            lines={[
              t("abilities.skill.technical", { value: skill.name }),
              skill.category ? t("abilities.skill.category", { value: skill.category }) : null,
              facts?.version ? t("abilities.skill.version", { value: facts.version }) : null,
              facts?.author ? t("abilities.skill.author", { value: facts.author }) : null,
              facts?.license ? t("abilities.skill.license", { value: facts.license }) : null,
              skill.uses > 0
                ? t("abilities.skill.used", { count: skill.uses })
                : t("abilities.skill.neverUsed"),
              skill.locked ? t("abilities.skill.locked", { name }) : null,
              t("knowledge.freshStart", { name }),
              t("knowledge.profile", { profile: botId }),
            ]}
          />
        </Fold>
      </View>
    </View>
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
  const navigation = useNavigation();
  const remove = useRemoveSkill({
    botId,
    name,
    skill: skill.name,
    company,
    // The person may have left while it was being removed.
    onRemoved: () => {
      if (navigation.isFocused()) back(`/bots/${botId}/abilities`);
    },
  });
  return (
    <ListGroup footer={company ? t("abilities.skill.removeForAllNote") : undefined}>
      <Row
        testID="skill-remove"
        danger
        title={company ? t("abilities.skill.removeForAll") : t("abilities.skill.remove", { name })}
        disabled={remove.isPending}
        onPress={() => remove.mutate()}
      />
    </ListGroup>
  );
}
