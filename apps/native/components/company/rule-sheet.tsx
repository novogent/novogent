import {
  RULE_GUIDE_CHARS,
  RULE_TITLE_MAX,
  RULE_WHEN_MAX,
  type Rules,
  type RuleView,
} from "@novogent/api/schemas/rules";
import { useRuleAuthor, useRuleForm, useWholeRule } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Select } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Loaded, Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { Hourglass, TriangleAlert } from "lucide-react-native";
import { View } from "react-native";

import { useBotNames, useRulePlace, useTeamName } from "@/components/company/rule-change";
import { useRosterWords } from "@/components/roster/words";
import { go } from "@/lib/go";

export { useRuleError } from "@novogent/core/queries";

/** One rule in a sheet: a new one, one to change, or one to read when somebody else answers for it. */
export function RuleSheet({
  rule,
  rules,
  bot,
  open,
  onOpenChange,
}: {
  /** The rule the sheet opened on; null for a new one. */
  rule: RuleView | null;
  rules: Rules;
  /** The Bot a new rule is for, on that Bot's own page; without it the person chooses whom it is for. */
  bot?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const whole = useWholeRule(rule, open);
  const done = () => onOpenChange(false);
  return (
    <Sheet
      open={open}
      onClose={done}
      title={t(rule === null ? "rules.add" : rule.canEdit ? "rules.edit" : "rules.view")}
    >
      <View className="px-4 pb-2">
        {rule === null ? (
          <RuleForm rule={null} rules={rules} bot={bot} onDone={done} />
        ) : (
          <Loaded query={whole} failed={t("rules.loadError")}>
            {(data) => <RuleForm key={data.id} rule={data} rules={rules} onDone={done} />}
          </Loaded>
        )}
      </View>
    </Sheet>
  );
}

function RuleForm({
  rule: read,
  rules,
  bot: preset,
  onDone,
}: {
  rule: RuleView | null;
  rules: Rules;
  bot?: string | undefined;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const botName = useBotNames();
  const teamName = useTeamName();
  const placeOf = useRulePlace();
  const author = useRuleAuthor(botName, useRosterWords().time);
  const form = useRuleForm({ rule: read, rules, bot: preset, onDone });
  const { rule, scope, forWork, remove } = form;
  const locked = form.locked !== null;
  const decision = rule?.waiting?.decision;

  return (
    <View testID="rule-form" className="gap-4.5">
      {rule?.waiting ? (
        <Notice
          icon={Hourglass}
          action={
            decision ? (
              <Button
                size="sm"
                onPress={() => {
                  onDone();
                  go(`/company/decisions/${decision}`);
                }}
              >
                {t("rules.form.seeDecision")}
              </Button>
            ) : undefined
          }
        >
          {t(rule.waiting.removal ? "rules.waitingRemoval" : "rules.waiting")}
        </Notice>
      ) : null}
      {rule ? (
        <Text size="subhead" tone="ink-2" className="px-1">
          {`${placeOf(rule)} · ${author(rule)}`}
        </Text>
      ) : preset ? null : (
        <Choice label={t("rules.scope.label")} hint={form.scopeHint}>
          <Segmented
            legend={t("rules.scope.label")}
            value={scope}
            options={form.scopes.map((value) => ({ value, label: t(`rules.scope.${value}`) }))}
            onChange={form.setScope}
          />
        </Choice>
      )}
      {rule === null && scope === "team" && rules.teams.length > 1 ? (
        <Select
          testID="rule-team"
          label={t("rules.scope.pickTeam")}
          value={form.team}
          options={rules.teams.map(({ lead }) => ({ value: lead, label: teamName(lead) }))}
          onChange={form.setTeam}
        />
      ) : null}
      {rule === null && !preset && scope === "bot" ? (
        <Select
          testID="rule-bot"
          label={t("rules.scope.pickBot")}
          value={form.bot}
          options={rules.bots.map((value) => ({ value, label: botName(value) }))}
          onChange={form.setBot}
        />
      ) : null}
      <Field
        testID="rule-title"
        label={t("rules.form.title")}
        value={form.title}
        editable={!locked}
        maxLength={RULE_TITLE_MAX}
        autoComplete="off"
        placeholder={t("rules.form.titlePlaceholder")}
        onChangeText={form.setTitle}
      />
      {locked ? null : (
        <Choice
          label={t("rules.form.when")}
          hint={t(forWork ? "rules.form.guideHint" : "rules.form.alwaysHint")}
        >
          <Segmented
            legend={t("rules.form.when")}
            value={forWork ? "work" : "always"}
            options={[
              { value: "always", label: t("rules.form.always") },
              { value: "work", label: t("rules.form.forWork") },
            ]}
            onChange={(value) => form.setForWork(value === "work")}
          />
        </Choice>
      )}
      {forWork ? (
        <Field
          testID="rule-when"
          label={t("rules.form.work")}
          value={form.readWhen}
          editable={!locked}
          maxLength={RULE_WHEN_MAX}
          autoComplete="off"
          placeholder={t("rules.form.workPlaceholder")}
          onChangeText={form.setReadWhen}
        />
      ) : null}
      <Field
        testID="rule-text"
        label={t("rules.form.text")}
        multiline
        value={form.text}
        editable={!locked}
        maxLength={RULE_GUIDE_CHARS}
        placeholder={t("rules.form.textPlaceholder")}
        onChangeText={form.setText}
      />
      {form.bindingHint ? (
        <View className="flex-row items-center gap-3 px-1">
          <View className="flex-1">
            <Text size="subhead" strong>
              {t("rules.form.binding")}
            </Text>
            <Text size="footnote" tone="ink-2">
              {form.bindingHint}
            </Text>
          </View>
          <Switch
            testID="rule-binding"
            label={`${t("rules.form.binding")}, ${form.bindingHint}`}
            checked={form.binding}
            onCheckedChange={form.setBinding}
          />
        </View>
      ) : null}
      {form.locked !== null ? (
        <Text size="footnote" tone="ink-2" className="px-1">
          {form.locked}
        </Text>
      ) : (
        <View className="gap-2">
          {form.failure ? (
            <Notice tone="danger" icon={TriangleAlert}>
              {form.failure}
            </Notice>
          ) : null}
          <Button
            testID="save-rule"
            variant="primary"
            size="lg"
            busy={form.saving}
            disabled={!form.ready}
            onPress={form.save}
          >
            {t("rules.form.save")}
          </Button>
          {remove ? (
            <Button
              testID="remove-rule"
              variant="quietDanger"
              size="lg"
              busy={form.removing}
              disabled={form.busy}
              onPress={remove}
            >
              {t("rules.form.remove")}
            </Button>
          ) : null}
        </View>
      )}
    </View>
  );
}

function Choice({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <View className="gap-1.5">
      <Text size="subhead" strong className="px-1">
        {label}
      </Text>
      {children}
      <Text size="footnote" tone="ink-2" className="px-1">
        {hint}
      </Text>
    </View>
  );
}
