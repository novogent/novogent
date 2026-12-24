import type { TemplatePreview } from "@novogent/api/schemas/templates";
import { writtenOut } from "@novogent/api/schemas/written-out";
import { TEMPLATE_NAME_MAX } from "@novogent/core";
import { useTemplateInstall, useTemplateRead } from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Card, ListGroup, Row } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState, Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { TriangleAlert } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { ReadText } from "@/components/bot-editor/arrival-review";
import { MakerGate } from "@/components/bot-page/rights";
import { HomeChoice, useHomeChoice } from "@/components/roster/home-choice";
import { useShell } from "@/components/shell/shell-context";
import { TextFiles } from "@/components/text-files";
import { back, go } from "@/lib/go";

/**
 * A Bot made from a template link: the person pastes the link, reads every part the template
 * carries (instructions, each file of each skill, each routine's prompt and schedule), keeps what
 * they want and names the Bot; Hermes's installer brings the parts in, the routines paused.
 */
export default function FromLinkRoute() {
  return (
    <MakerGate owner>
      <FromLinkScreen />
    </MakerGate>
  );
}

function FromLinkScreen() {
  const { t } = useTranslation();
  const [link, setLink] = useState("");
  const { read, busy, problem, found } = useTemplateRead();
  const submit = () => {
    if (link.trim() && !busy) read(link);
  };
  return (
    <Page
      title={t("botEditor.fromLink.title")}
      intro={t("botEditor.fromLink.intro")}
      onBack={() => back("/bots/new")}
    >
      <Field
        testID="template-link"
        label={t("botEditor.fromLink.link")}
        error={problem ?? undefined}
        value={link}
        onChangeText={setLink}
        onSubmitEditing={submit}
        returnKeyType="go"
        keyboardType="url"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        placeholder={t("botEditor.fromLink.placeholder")}
      />
      <Button
        testID="template-read"
        variant={found ? "secondary" : "primary"}
        size="lg"
        disabled={!link.trim()}
        busy={busy}
        onPress={submit}
      >
        {busy ? t("botEditor.fromLink.reading") : t("botEditor.fromLink.read")}
      </Button>
      {found ? <Review key={found.link} {...found} /> : null}
    </Page>
  );
}

function Review({ link, template }: { link: string; template: TemplatePreview }) {
  const { t, i18n } = useTranslation();
  const { roster } = useShell();
  const [home, setHome] = useState("primary");
  const choice = useHomeChoice(home);
  const form = useTemplateInstall({
    link,
    template,
    roster,
    choice,
    open: (botId) => go(`/bots/${botId}`),
  });
  const { answers, busy } = form;

  return (
    <View testID="template-review" className="gap-6 pt-2">
      <Card>
        <View className="gap-1 px-4 py-2">
          <Text size="subhead" strong>
            {template.name}
          </Text>
          {template.description ? (
            <Text size="footnote" tone="ink-2">
              {template.description}
            </Text>
          ) : null}
          <Text size="caption" tone="ink-2">
            {template.source === "novogent"
              ? t("botEditor.fromLink.sourceNovogent")
              : t("botEditor.fromLink.sourceHermes")}
          </Text>
        </View>
      </Card>

      {template.instructions !== null ? (
        <ListGroup title={t("botEditor.fromLink.instructions")}>
          <Row
            title={t("botEditor.fromLink.keepInstructions")}
            trailing={
              <Switch
                checked={form.instructions}
                onCheckedChange={form.setInstructions}
                label={t("botEditor.fromLink.keepInstructions")}
              />
            }
          />
          <View className="px-4 py-3">
            <ReadText>{writtenOut(template.instructions)}</ReadText>
          </View>
          {answers.length > 0 ? (
            <View className="px-4 py-3">
              <Text size="footnote" strong>
                {t("botEditor.fromLink.answers")}
              </Text>
              <Text size="footnote" tone="ink-2" selectable>
                {writtenOut(answers.join("\n"))}
              </Text>
            </View>
          ) : null}
        </ListGroup>
      ) : null}

      {template.skills.length > 0 ? (
        <ListGroup title={t("botEditor.fromLink.skills")}>
          {template.skills.map((skill) => (
            <View key={skill.name}>
              <Row
                title={skill.name}
                subtitle={skill.description ? writtenOut(skill.description) : undefined}
                trailing={
                  <Switch
                    checked={form.skills.has(skill.name)}
                    onCheckedChange={() => form.toggleSkill(skill.name)}
                    label={t("botEditor.fromLink.keep", { name: skill.name })}
                  />
                }
              />
              <View className="px-4 pb-2">
                <TextFiles files={skill.files} />
              </View>
            </View>
          ))}
        </ListGroup>
      ) : null}

      {template.routines.length > 0 ? (
        <ListGroup
          title={t("botEditor.fromLink.routines")}
          footer={t("botEditor.fromLink.routinesNote")}
        >
          {template.routines.map((routine) => (
            <View key={routine.id} className="flex-row items-start gap-3 px-4 py-3">
              <View className="flex-1 gap-0.5">
                <Text size="subhead" strong>
                  {routine.name}
                </Text>
                {routine.schedule ? (
                  <Text size="caption" tone="ink-2" selectable>
                    {routine.timezone
                      ? `${routine.schedule} · ${routine.timezone}`
                      : routine.schedule}
                  </Text>
                ) : null}
                {routine.times !== null ? (
                  <Text size="caption" tone="ink-2">
                    {t("botEditor.fromLink.routineTimes", { count: routine.times })}
                  </Text>
                ) : null}
                {routine.skills.length > 0 ? (
                  <Text size="caption" tone="ink-2">
                    {t("botEditor.fromLink.routineSkills", {
                      skills: joinList(routine.skills, i18n.language),
                    })}
                  </Text>
                ) : null}
                {routine.prompt ? (
                  <Text size="footnote" tone="ink-2" selectable className="mt-1">
                    {writtenOut(routine.prompt)}
                  </Text>
                ) : null}
              </View>
              <Switch
                checked={form.routines.has(routine.id)}
                onCheckedChange={() => form.toggleRoutine(routine.id)}
                label={t("botEditor.fromLink.keepRoutine", { name: routine.name })}
              />
            </View>
          ))}
        </ListGroup>
      ) : null}

      {template.leftOut.length > 0 ? (
        <Text size="footnote" tone="ink-2" className="px-1">
          {t("botEditor.fromLink.leftOut", { items: joinList(template.leftOut, i18n.language) })}
        </Text>
      ) : null}

      {form.empty ? (
        <EmptyState title={t("botEditor.fromLink.nothing")} />
      ) : (
        <View className="gap-4">
          <HomeChoice id="template-home" choice={choice} onChange={setHome} disabled={busy} />
          <Field
            testID="template-bot-name"
            label={t("botEditor.fromLink.name")}
            value={form.name}
            maxLength={TEMPLATE_NAME_MAX}
            autoComplete="off"
            onChangeText={form.setName}
          />
          {form.problem ? (
            <Notice tone="danger" icon={TriangleAlert}>
              {form.problem}
            </Notice>
          ) : null}
          <Button
            testID="template-install"
            variant="primary"
            size="lg"
            disabled={!form.ready}
            busy={busy}
            onPress={form.install}
          >
            {form.action}
          </Button>
        </View>
      )}
    </View>
  );
}
