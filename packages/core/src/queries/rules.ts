import type { Rules, RuleSaved, RuleScope, RuleView } from "@novogent/api/schemas/rules";
import { useTranslation } from "@novogent/i18n";
import { isDefinedError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";

import { useApi } from "./api.ts";
import type { NameOfBot } from "./decisions.ts";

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

/** The rules the person may see, and the sheet that opens one of them or a new one. */
export function useRulesPage() {
  const { orpc } = useApi();
  const list = useQuery({ ...orpc.rules.list.queryOptions(), meta: { ownErrorState: true } });
  const [open, setOpen] = useState(false);
  const [rule, setRule] = useState<RuleView | null>(null);
  const show = (next: RuleView | null) => {
    setRule(next);
    setOpen(true);
  };
  const none = list.data?.rules.length === 0;
  return {
    list,
    none,
    some: list.data !== undefined && !none,
    /** The rule the sheet shows; null for a new one. */
    rule,
    open,
    setOpen,
    show,
    add: () => show(null),
  };
}

/** The working rules one Bot follows whoever it works for, the strongest first. */
export function useBotRules(botId: string) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.rules.list.queryOptions({ input: { bot: botId } }),
    meta: { ownErrorState: true },
  });
}

/** One rule whole, read once per opening of its sheet. */
export function useWholeRule(rule: RuleView | null, open: boolean): UseQueryResult<RuleView> {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.rules.get.queryOptions({ input: { id: rule?.id ?? "" } }),
    enabled: open && rule !== null,
    // A change that arrives meanwhile must not replace what is being typed.
    staleTime: 0,
    gcTime: 0,
    meta: { ownErrorState: true },
  });
}

/** One rule in a list: what it says or when it is read, and what sets it apart. */
export function useRuleLine() {
  const { t } = useTranslation();
  return (rule: RuleView, source?: string) => {
    const says = rule.readWhen ? t("rules.readWhen", { when: rule.readWhen }) : rule.text;
    return {
      subtitle: [source, says].filter(Boolean).join(" · "),
      detail: rule.waiting
        ? t(rule.waiting.removal ? "rules.waitingRemoval" : "rules.waiting")
        : rule.binding
          ? t("rules.binding")
          : undefined,
    };
  };
}

/** Who wrote a rule last, and through which Bot; a Bot's own lesson has no person behind it. */
export function useRuleAuthor(botName: NameOfBot, time: (at: number, now: number) => string) {
  const { t } = useTranslation();
  return ({ updatedBy, updatedAt, viaBot }: RuleView): string => {
    const words = { name: updatedBy ?? t("rules.someone"), when: time(updatedAt, Date.now()) };
    if (viaBot && updatedBy === null)
      return t("rules.learnedBy", { when: words.when, bot: botName(viaBot) });
    return viaBot
      ? t("rules.writtenVia", { ...words, bot: botName(viaBot) })
      : t("rules.writtenBy", words);
  };
}

/**
 * The form of a rule: a new one, one to change, or one only to read when somebody else answers for
 * it. `bot` is the Bot a new rule is for; without it the person chooses whom it is for.
 */
export function useRuleForm({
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
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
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
      tell({ text: told(saved) });
      onDone();
    },
  });
  const remove = useMutation({
    mutationFn: ({ id, updatedAt }: RuleView) => client.rules.remove({ id, updatedAt }),
    onSuccess: (removed) => {
      refresh();
      const { before } = removed;
      tell({
        text: t(removed.told ? "rules.removedTold" : "rules.removed"),
        ...(before
          ? {
              action: {
                label: t("rules.undo"),
                onPress: () =>
                  void client.rules
                    .save({ ...place, ...before })
                    .then(refresh, (error: unknown) =>
                      tell({ tone: "error", text: errorText(error) }),
                    ),
              },
            }
          : {}),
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
  return {
    rule,
    scope,
    setScope,
    scopes,
    scopeHint: t(
      scope === "company" && rules.owner
        ? "rules.scope.companyHintOwner"
        : `rules.scope.${scope}Hint`,
    ),
    bot,
    setBot,
    team,
    setTeam,
    title,
    setTitle,
    forWork,
    setForWork,
    readWhen,
    setReadWhen,
    text,
    setText,
    binding,
    setBinding,
    /** What a binding rule does here; null where it cannot bind. */
    bindingHint:
      mayBind && !locked && scope !== "person" ? t(`rules.form.bindingHint.${scope}`) : null,
    /** Why the rule is only to read; null when the person may change it. */
    locked: locked ? t(`rules.form.locked.${scope === "person" ? "company" : scope}`) : null,
    failure: failed ? errorText(failed) : null,
    ready,
    busy,
    saving: save.isPending,
    removing: remove.isPending,
    save: () => {
      if (ready && !locked) save.mutate();
    },
    /** Removes the rule; null for a new one and one already on its way out. */
    remove: rule && !rule.waiting?.removal ? () => remove.mutate(rule) : null,
  };
}
