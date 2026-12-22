import {
  RULE_GUIDE_CHARS,
  RULE_TITLE_MAX,
  RULE_WHEN_MAX,
  type Rules,
  type RuleSaved,
  type RuleScope,
  type RuleView,
} from "@novogent/api/schemas/rules";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { Switch } from "@novogent/ui/components/switch";
import { isDefinedError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { useRulePlace, useTeamName } from "@/components/company/rule-change";
import { useRosterWords } from "@/components/roster/words";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";
import { client, orpc } from "@/utils/orpc";

/** What stopped a save, in the person's words. */
export function useRuleError() {
  const { t } = useTranslation();
  return (error: unknown): string => {
    const code = (error as { code?: unknown } | null)?.code;
    if (code === "CONFLICT" || code === "NOT_FOUND") return t("rules.conflict");
    if (code === "FORBIDDEN") return t("rules.form.refused");
    if (code === "RULES_FULL" && isDefinedError(error as Error)) {
      const { data } = error as unknown as {
        data: { of: "chars" | "guides"; used: number; max: number };
      };
      return data.of === "chars" ? t("rules.tooLong", data) : t("rules.tooMany", { max: data.max });
    }
    return t("rules.failed");
  };
}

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
  const whole = useQuery({
    ...orpc.rules.get.queryOptions({ input: { id: rule?.id ?? "" } }),
    enabled: open && rule !== null,
    // Read once per opening: a change that arrives meanwhile must not replace what is being typed.
    staleTime: 0,
    gcTime: 0,
    meta: { ownErrorState: true },
  });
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
        <RuleForm
          key={whole.data.id}
          rule={whole.data}
          rules={rules}
          onDone={() => onOpenChange(false)}
        />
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
  const queryClient = useQueryClient();
  const botName = useBotNames();
  const teamName = useTeamName();
  const placeOf = useRulePlace();
  const words = useRosterWords();
  const errorText = useRuleError();
  // The version this form opened on; a save answers for that one.
  const [rule] = useState(read);
  const [scope, setScope] = useState<RuleScope>(rule?.scope ?? (preset ? "bot" : "person"));
  const [bot, setBot] = useState<string | null>(rule?.bot ?? preset ?? rules.bots[0] ?? null);
  const [team, setTeam] = useState<string | null>(rule?.team ?? rules.teams[0]?.lead ?? null);
  const [title, setTitle] = useState(rule?.title ?? "");
  const [forWork, setForWork] = useState(rule?.readWhen != null);
  const [readWhen, setReadWhen] = useState(rule?.readWhen ?? "");
  const [text, setText] = useState(rule?.text ?? "");
  const [binding, setBinding] = useState(rule?.binding ?? false);
  const bindingHint = useId();

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: orpc.rules.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
  };
  const place = {
    scope,
    team: scope === "team" ? team : null,
    bot: scope === "bot" ? bot : null,
  };
  const mayBind =
    scope === "company"
      ? rules.owner
      : scope === "team"
        ? rules.teams.some((each) => each.lead === team && each.binds)
        : scope === "bot";
  const told = ({ told }: RuleSaved) =>
    t(told === "owner" ? "rules.savedOwner" : told === "lead" ? "rules.savedLead" : "rules.saved");
  const save = useMutation({
    mutationFn: () =>
      client.rules.save({
        ...(rule ? { id: rule.id, updatedAt: rule.updatedAt } : {}),
        ...place,
        title,
        readWhen: forWork ? readWhen : null,
        text,
        binding: mayBind && binding,
      }),
    onSuccess: (saved) => {
      refresh();
      toast(told(saved));
      onDone();
    },
  });
  const remove = useMutation({
    mutationFn: ({ id, updatedAt }: RuleView) => client.rules.remove({ id, updatedAt }),
    onSuccess: (removed) => {
      refresh();
      const { before } = removed;
      toast(t(removed.told ? "rules.removedTold" : "rules.removed"), {
        action: before
          ? {
              label: t("rules.undo"),
              onClick: () =>
                void client.rules
                  .save({ ...place, ...before })
                  .then(refresh, (error: unknown) => toast.error(errorText(error))),
            }
          : undefined,
      });
      onDone();
    },
  });

  const locked = rule !== null && !rule.canEdit;
  const busy = save.isPending || remove.isPending;
  const failed = save.error ?? remove.error;
  const ready =
    title.trim() !== "" && text.trim() !== "" && (!forWork || readWhen.trim() !== "") && !busy;
  const scopes: readonly RuleScope[] = [
    "person",
    ...(rules.bots.length > 0 ? (["bot"] as const) : []),
    ...(rules.teams.length > 0 ? (["team"] as const) : []),
    "company",
  ];

  return (
    <form
      id="rule-form"
      className="flex flex-col gap-4.5 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !locked) save.mutate();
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
          {rule.viaBot
            ? t("rules.writtenVia", {
                name: rule.updatedBy ?? t("rules.someone"),
                bot: botName(rule.viaBot),
                when: words.time(rule.updatedAt, Date.now()),
              })
            : t("rules.writtenBy", {
                name: rule.updatedBy ?? t("rules.someone"),
                when: words.time(rule.updatedAt, Date.now()),
              })}
        </p>
      ) : preset ? null : (
        <div className="space-y-1.5">
          <p aria-hidden className="text-subhead font-medium">
            {t("rules.scope.label")}
          </p>
          <Segmented
            legend={t("rules.scope.label")}
            value={scope}
            options={scopes.map((value) => ({
              value,
              label: t(`rules.scope.${value}`),
              name: t(`rules.scope.${value}`),
            }))}
            onChange={setScope}
          />
          <p className="text-footnote text-pretty text-ink-2">
            {t(
              scope === "company" && rules.owner
                ? "rules.scope.companyHintOwner"
                : `rules.scope.${scope}Hint`,
            )}
          </p>
        </div>
      )}
      {rule === null && scope === "team" && rules.teams.length > 1 ? (
        <Field label={t("rules.scope.pickTeam")}>
          {({ id }) => (
            <Select
              id={id}
              name="rule-team"
              value={team}
              options={rules.teams.map(({ lead }) => ({ value: lead, label: teamName(lead) }))}
              onValueChange={setTeam}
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
              value={bot}
              options={rules.bots.map((value) => ({ value, label: botName(value) }))}
              onValueChange={setBot}
            />
          )}
        </Field>
      ) : null}
      <Field label={t("rules.form.title")}>
        {({ id }) => (
          <Input
            id={id}
            name="rule-title"
            value={title}
            readOnly={locked}
            maxLength={RULE_TITLE_MAX}
            autoComplete="off"
            placeholder={t("rules.form.titlePlaceholder")}
            onChange={(event) => setTitle(event.target.value)}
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
            onChange={(value) => setForWork(value === "work")}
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
              value={readWhen}
              readOnly={locked}
              maxLength={RULE_WHEN_MAX}
              autoComplete="off"
              placeholder={t("rules.form.workPlaceholder")}
              onChange={(event) => setReadWhen(event.target.value)}
            />
          )}
        </Field>
      ) : null}
      <Field label={t("rules.form.text")}>
        {({ id }) => (
          <Textarea
            id={id}
            name="rule-text"
            value={text}
            readOnly={locked}
            maxLength={RULE_GUIDE_CHARS}
            placeholder={t("rules.form.textPlaceholder")}
            onChange={(event) => setText(event.target.value)}
          />
        )}
      </Field>
      {mayBind && !locked && scope !== "person" ? (
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-subhead font-medium">{t("rules.form.binding")}</p>
            <p id={bindingHint} className="text-footnote text-pretty text-ink-2">
              {t(`rules.form.bindingHint.${scope}`)}
            </p>
          </div>
          <Switch
            id="rule-binding"
            label={t("rules.form.binding")}
            describedBy={bindingHint}
            checked={binding}
            onCheckedChange={setBinding}
          />
        </div>
      ) : null}
      {locked ? (
        <p className="text-footnote text-pretty text-ink-2">
          {t(`rules.form.locked.${scope === "person" ? "company" : scope}`)}
        </p>
      ) : (
        <>
          {failed ? <Notice tone="danger">{errorText(failed)}</Notice> : null}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {rule && !rule.waiting?.removal ? (
              <Button
                variant="quietDanger"
                data-action="remove-rule"
                busy={remove.isPending}
                disabled={busy}
                onClick={() => remove.mutate(rule)}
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
              busy={save.isPending}
              disabled={!ready}
            >
              {t("rules.form.save")}
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
