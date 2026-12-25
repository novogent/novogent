import {
  RULE_GUIDE_CHARS,
  RULE_TITLE_MAX,
  RULE_WHEN_MAX,
  type Rules,
  type RuleView,
} from "@novogent/api/schemas/rules";
import { useRuleAuthor, useRuleForm, useWholeRule } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { Switch } from "@novogent/ui/components/switch";
import { Link } from "@tanstack/react-router";
import { useId } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { useRulePlace, useTeamName } from "@/components/company/rule-change";
import { TaughtNote } from "@/components/lessons/taught-note";
import { useRosterWords } from "@/components/roster/words";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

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
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="wide"
      title={t(rule === null ? "rules.add" : rule.canEdit ? "rules.edit" : "rules.view")}
    >
      {rule === null ? (
        <RuleForm rule={null} rules={rules} bot={bot} onDone={() => onOpenChange(false)} />
      ) : whole.data ? (
        <div className="space-y-4.5">
          <RuleForm
            key={whole.data.id}
            rule={whole.data}
            rules={rules}
            onDone={() => onOpenChange(false)}
          />
          <TaughtNote of={{ rule: whole.data.id }} />
        </div>
      ) : whole.isError ? (
        <LoadError message={t("rules.loadError")} onRetry={() => void whole.refetch()} />
      ) : (
        <ListSkeleton />
      )}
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
  const bindingHint = useId();

  return (
    <form
      id="rule-form"
      className="flex flex-col gap-4.5 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        form.save();
      }}
    >
      {rule?.waiting ? (
        <Notice
          id="rule-waiting"
          action={
            rule.waiting.decision ? (
              <Link
                to="/company/decisions/$decisionId"
                params={{ decisionId: rule.waiting.decision }}
                className={buttonVariants({ size: "sm" })}
              >
                {t("rules.form.seeDecision")}
              </Link>
            ) : undefined
          }
        >
          {t(rule.waiting.removal ? "rules.waitingRemoval" : "rules.waiting")}
        </Notice>
      ) : null}
      {rule ? (
        <p className="text-subhead text-ink-2">
          {placeOf(rule)}
          {" · "}
          {author(rule)}
        </p>
      ) : preset ? null : (
        <div className="space-y-1.5">
          <p aria-hidden className="text-subhead font-medium">
            {t("rules.scope.label")}
          </p>
          <Segmented
            legend={t("rules.scope.label")}
            value={scope}
            options={form.scopes.map((value) => ({
              value,
              label: t(`rules.scope.${value}`),
              name: t(`rules.scope.${value}`),
            }))}
            onChange={form.setScope}
          />
          <p className="text-footnote text-pretty text-ink-2">{form.scopeHint}</p>
        </div>
      )}
      {rule === null && scope === "team" && rules.teams.length > 1 ? (
        <Field label={t("rules.scope.pickTeam")}>
          {({ id }) => (
            <Select
              id={id}
              name="rule-team"
              value={form.team}
              options={rules.teams.map(({ lead }) => ({ value: lead, label: teamName(lead) }))}
              onValueChange={form.setTeam}
            />
          )}
        </Field>
      ) : null}
      {rule === null && !preset && scope === "bot" ? (
        <Field label={t("rules.scope.pickBot")}>
          {({ id }) => (
            <Select
              id={id}
              name="rule-bot"
              value={form.bot}
              options={rules.bots.map((value) => ({ value, label: botName(value) }))}
              onValueChange={form.setBot}
            />
          )}
        </Field>
      ) : null}
      <Field label={t("rules.form.title")}>
        {({ id }) => (
          <Input
            id={id}
            name="rule-title"
            value={form.title}
            readOnly={locked}
            maxLength={RULE_TITLE_MAX}
            autoComplete="off"
            placeholder={t("rules.form.titlePlaceholder")}
            onChange={(event) => form.setTitle(event.target.value)}
          />
        )}
      </Field>
      {locked ? null : (
        <div className="space-y-1.5">
          <p aria-hidden className="text-subhead font-medium">
            {t("rules.form.when")}
          </p>
          <Segmented
            legend={t("rules.form.when")}
            value={forWork ? "work" : "always"}
            options={[
              { value: "always", label: t("rules.form.always"), name: t("rules.form.always") },
              { value: "work", label: t("rules.form.forWork"), name: t("rules.form.forWork") },
            ]}
            onChange={(value) => form.setForWork(value === "work")}
          />
          <p className="text-footnote text-pretty text-ink-2">
            {t(forWork ? "rules.form.guideHint" : "rules.form.alwaysHint")}
          </p>
        </div>
      )}
      {forWork ? (
        <Field label={t("rules.form.work")}>
          {({ id }) => (
            <Input
              id={id}
              name="rule-when"
              value={form.readWhen}
              readOnly={locked}
              maxLength={RULE_WHEN_MAX}
              autoComplete="off"
              placeholder={t("rules.form.workPlaceholder")}
              onChange={(event) => form.setReadWhen(event.target.value)}
            />
          )}
        </Field>
      ) : null}
      <Field label={t("rules.form.text")}>
        {({ id }) => (
          <Textarea
            id={id}
            name="rule-text"
            value={form.text}
            readOnly={locked}
            maxLength={RULE_GUIDE_CHARS}
            placeholder={t("rules.form.textPlaceholder")}
            onChange={(event) => form.setText(event.target.value)}
          />
        )}
      </Field>
      {form.bindingHint ? (
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-subhead font-medium">{t("rules.form.binding")}</p>
            <p id={bindingHint} className="text-footnote text-pretty text-ink-2">
              {form.bindingHint}
            </p>
          </div>
          <Switch
            id="rule-binding"
            label={t("rules.form.binding")}
            describedBy={bindingHint}
            checked={form.binding}
            onCheckedChange={form.setBinding}
          />
        </div>
      ) : null}
      {locked ? (
        <p className="text-footnote text-pretty text-ink-2">{form.locked}</p>
      ) : (
        <>
          {form.failure ? <Notice tone="danger">{form.failure}</Notice> : null}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {remove ? (
              <Button
                variant="quietDanger"
                data-action="remove-rule"
                busy={form.removing}
                disabled={form.busy}
                onClick={remove}
              >
                {t("rules.form.remove")}
              </Button>
            ) : (
              <span />
            )}
            <Button
              type="submit"
              variant="primary"
              data-action="save-rule"
              busy={form.saving}
              disabled={!form.ready}
            >
              {t("rules.form.save")}
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
