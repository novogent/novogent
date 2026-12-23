import {
  PLAN_RESERVES,
  POLICY_FIELDS,
  POLICY_MAX_CHARS,
  type Advice,
  type ApprovalMode,
  type OperatingPolicy,
  type PolicyApplied,
  type PolicyView,
} from "@novogent/api/schemas/company";
import { workPlaceValueSchema } from "@novogent/api/schemas/work-place";
import {
  addTopic,
  centsFrom,
  dollarsText,
  isBuiltInTopic,
  normalized,
  policyChanged,
  removeTopic,
  setLevel,
  switchTopic,
} from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button, IconButton, iconButtonVariants } from "@novogent/ui/components/button";
import { Input, Textarea } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Switch } from "@novogent/ui/components/switch";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ChevronRight,
  FileText,
  History,
  Inbox,
  MessageSquare,
  Plus,
  Scale,
  Shield,
  User,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useId, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { Sheet } from "@/components/bot-page/sheet";
import { RecentChanges, useRecentChanges, useUndoChange } from "@/components/company/changes";
import { useOwnComputerRule } from "@/components/company/work-place";
import { IconDisc } from "@/components/icon-disc";
import { Page } from "@/components/page";
import { useRosterWords } from "@/components/roster/words";
import { useWide } from "@/components/shell/browser";
import { ListSkeleton, LoadError } from "@/components/states";
import { useNumbers } from "@/lib/use-numbers";
import { client, orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/company/policy")({
  component: PolicyScreen,
});

const MODES: readonly ApprovalMode[] = ["off", "smart", "manual"];
const ADVICE: readonly Advice[] = ["asked", "matters", "always"];
/** The parts of the policy the wide page shows one at a time, in this order. */
const GROUPS = ["levels", "closed", "work", "safety"] as const;
type Group = (typeof GROUPS)[number];
type Level = keyof OperatingPolicy["levels"];
/** A save made on this page: the version it wrote and the words that say how it reached the Bots. */
type Saved = { at: number | null; words: string };

const heading = "font-heading text-body compact:text-title";
const POLICY_ONLY = ["policy"] as const;
/** The page's history also shows the rule on where Bots work, which its own choice saves. */
const PAGE_CHANGES = ["policy", "workPlace"] as const;
const note = "text-footnote text-pretty text-ink-2 compact:text-subhead";

/**
 * The operating policy every Bot works under (plan 5.4): who decides what, the spending limit,
 * what always goes to a person, how Bots work together and the safety settings. The superadmin
 * edits it; everyone reads it.
 */
function PolicyScreen() {
  const { t } = useTranslation();
  const view = useQuery({ ...orpc.company.policy.queryOptions(), meta: { ownErrorState: true } });
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  // Lives above the form, which starts again from every saved version.
  const [saved, setSaved] = useState<Saved | null>(null);

  if (view.isPending || view.isError)
    return (
      <Page
        title={t("company.policy.title")}
        intro={t("company.policy.intro")}
        back={{ to: "/company" }}
      >
        {view.isPending ? (
          <ListSkeleton label={t("common.loading")} rows={4} />
        ) : (
          <LoadError
            message={t("company.policy.loadError")}
            retry={t("common.retry")}
            onRetry={() => void view.refetch()}
          />
        )}
      </Page>
    );
  return (
    // A saved change from elsewhere starts the form again from what is saved.
    <PolicyForm
      key={view.data.updatedAt ?? "defaults"}
      view={view.data}
      canEdit={access.data?.superadmin === true}
      saved={saved !== null && saved.at === view.data.updatedAt ? saved.words : null}
      onSaved={setSaved}
    />
  );
}

const tooLongSchema = z.object({ chars: z.number(), max: z.number() });

/** How many things the draft changes: each field, each decision level and each topic counts once. */
function changeCount(saved: OperatingPolicy, draft: OperatingPolicy): number {
  const before = normalized(saved);
  const after = normalized(draft);
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const fields = POLICY_FIELDS.filter(
    (field) => field !== "levels" && field !== "closedList" && !same(before[field], after[field]),
  ).length;
  const levels = (["act", "record"] as const).filter(
    (level) => before.levels[level] !== after.levels[level],
  ).length;
  const ids = new Set([...before.closedList, ...after.closedList].map((item) => item.id));
  const topics = [...ids].filter(
    (id) =>
      !same(
        before.closedList.find((item) => item.id === id),
        after.closedList.find((item) => item.id === id),
      ),
  ).length;
  return fields + levels + topics;
}

function PolicyForm({
  view,
  canEdit,
  saved,
  onSaved,
}: {
  view: PolicyView;
  canEdit: boolean;
  /** How the save made on this page reached the Bots, while it is the saved version. */
  saved: string | null;
  onSaved: (saved: Saved | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const wide = useWide();
  const words = useRosterWords();
  const numbers = useNumbers();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<OperatingPolicy>(view.policy);
  const [spend, setSpend] = useState(dollarsText(view.policy.spendLimitCents));
  const [topic, setTopic] = useState("");
  const [tooLong, setTooLong] = useState<{ chars: number; max: number } | null>(null);
  const [group, setGroup] = useState<Group>("levels");
  const [editing, setEditing] = useState<Level | "spend" | null>(null);
  const cents = centsFrom(spend);
  const next = cents === null ? draft : { ...draft, spendLimitCents: cents };
  const changed = policyChanged(view.policy, next);
  const count = changed ? changeCount(view.policy, next) : 0;
  const topicField = useId();
  const spendField = useId();
  const spendError = useId();

  const savedWords = (applied: PolicyApplied | null): string => {
    if (applied && (!applied.written || !applied.everyBot)) return t("company.policy.savedOffline");
    if (applied && applied.failed.length > 0)
      return t("company.policy.savedPartly", { bots: joinList(applied.failed, i18n.language) });
    return t("company.policy.saved");
  };

  const save = useMutation({
    mutationFn: () =>
      client.company.setPolicy({ policy: normalized(next), updatedAt: view.updatedAt }),
    onSuccess: (result) => {
      onSaved({ at: result.view.updatedAt, words: savedWords(result.applied) });
      queryClient.setQueryData(orpc.company.policy.queryKey(), result.view);
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
    },
    onError: (error) => {
      if (error instanceof ORPCError && error.code === "CONFLICT") {
        void queryClient.invalidateQueries({ queryKey: orpc.company.policy.queryKey() });
        toast.error(t("company.policy.conflict"));
        return;
      }
      const data = error instanceof ORPCError && error.code === "TOO_LONG" ? error.data : null;
      const parsed = tooLongSchema.safeParse(data);
      if (parsed.success) {
        setTooLong(parsed.data);
        setGroup("closed");
      } else toast.error(t("company.policy.saveFailed"));
    },
  });

  // The change log keeps every change; Undo puts back the policy's latest, the one saved here.
  const recent = useRecentChanges(POLICY_ONLY);
  const ownComputer = useOwnComputerRule();
  const latest = recent.data?.entries[0];
  const undoChange = useUndoChange();
  const undo = () => {
    if (latest?.undoable && !latest.undone)
      undoChange.mutate(latest.id, { onSuccess: () => onSaved(null) });
  };
  const reached = latest?.subject === "policy" ? latest.reach : null;
  const everyBot = reached !== null && reached.reached >= reached.of;
  const reach =
    latest?.subject !== "policy"
      ? null
      : reached === null
        ? t("company.policy.reachNone")
        : everyBot
          ? t("company.policy.reachAll", { of: reached.of })
          : t("company.policy.reachSome", reached);

  const change = (policy: OperatingPolicy) => {
    setTooLong(null);
    setDraft(policy);
  };
  const discard = () => {
    setTooLong(null);
    setDraft(view.policy);
    setSpend(dollarsText(view.policy.spendLimitCents));
  };
  const onAdd = () => {
    if (!topic.trim()) return;
    change(addTopic(draft, topic));
    setTopic("");
  };
  // The topic field sits inside the policy form, where Enter would save; there it adds the topic.
  const onTopicKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    onAdd();
  };
  const onSave = (event: FormEvent) => {
    event.preventDefault();
    if (canEdit && changed && cents !== null && !save.isPending) save.mutate();
  };

  const changedLine =
    view.updatedAt === null
      ? t("company.policy.neverChanged")
      : view.updatedBy
        ? t("company.policy.changedBy", {
            name: view.updatedBy,
            when: words.time(view.updatedAt, Date.now()),
          })
        : t("company.policy.changedBySomeone", { when: words.time(view.updatedAt, Date.now()) });
  const status = changed
    ? t("company.policy.unsaved", { count })
    : (saved ?? (canEdit ? changedLine : `${changedLine} ${t("settings.readOnly")}`));
  const amount = `$${dollarsText(cents ?? view.policy.spendLimitCents)}`;
  const onTopics = draft.closedList.filter((item) => item.on).length;
  const levelText = (level: Level) => draft.levels[level];

  const card = (wide ? "card px-6 py-5" : "card p-4") as string;

  const levels = (
    <section aria-labelledby="policy-levels" className={wide ? card : "card px-4 pt-4 pb-1.5"}>
      <h2 id="policy-levels" className={heading}>
        {t("company.policy.levels.title")}
      </h2>
      {wide ? (
        <>
          <p className={cn("mt-0.5", note)}>{t("company.policy.levels.footer")}</p>
          {(["act", "record"] as const).map((level) => (
            <LevelField
              key={level}
              level={level}
              value={levelText(level) ?? ""}
              disabled={!canEdit}
              onChange={(text) => change(setLevel(draft, level, text))}
            />
          ))}
          <div className="mt-4 flex gap-2.5">
            <IconDisc icon={User} />
            <div className="min-w-0 flex-1 pt-1.5">
              <p className="text-subhead font-medium compact:text-title">
                {t("company.policy.levels.person")}
              </p>
              <p className={cn("mt-0.5", note)}>{t("company.policy.levels.personDetail")}</p>
            </div>
          </div>
        </>
      ) : (
        <ol className="mt-1.5">
          {(["act", "record"] as const).map((level) => (
            <LevelLine
              key={level}
              level={level}
              own={levelText(level)}
              onEdit={canEdit ? () => setEditing(level) : null}
            />
          ))}
          <li className="flex gap-3 py-2.5 separator-t">
            <IconDisc icon={User} />
            <span className="min-w-0 flex-1">
              <span className="block text-subhead font-medium">
                {t("company.policy.levels.person")}
              </span>
              <span className="mt-0.5 line-clamp-2 text-footnote text-ink-2">
                {t("company.policy.levels.personDetail")}
              </span>
            </span>
          </li>
        </ol>
      )}
    </section>
  );

  const spendCard = (
    <section
      aria-labelledby="policy-spend"
      className={cn(card, "flex items-center", wide ? "gap-5" : "gap-3.5")}
    >
      <div className="min-w-0 flex-1">
        <h2 id="policy-spend" className={heading}>
          {t("company.policy.spend.title")}
        </h2>
        <p className={cn("mt-0.5", note)}>{t("company.policy.spend.footer")}</p>
      </div>
      {wide ? (
        <div className="flex shrink-0 flex-col gap-1">
          <label htmlFor={spendField} className="text-caption text-ink-3 compact:text-footnote">
            {t("company.policy.spend.label")}
            <span className="sr-only">, {t("company.policy.spend.currency")}</span>
          </label>
          <SpendInput
            id={spendField}
            errorId={spendError}
            value={spend}
            invalid={cents === null}
            disabled={!canEdit}
            onChange={(value) => {
              setTooLong(null);
              setSpend(value);
            }}
          />
          {cents === null ? (
            <p id={spendError} className="max-w-33 text-caption text-danger compact:text-footnote">
              {t("company.policy.spend.invalid")}
            </p>
          ) : null}
        </div>
      ) : canEdit ? (
        <button
          type="button"
          data-edit="spend"
          aria-label={t("company.policy.spend.change", { amount })}
          onClick={() => setEditing("spend")}
          className="pressable flex min-w-22 shrink-0 flex-col items-center rounded-xl bg-fill-1 px-3 py-2 transition-colors hover:bg-fill-2"
        >
          <SpendFigure amount={amount} />
        </button>
      ) : (
        <div className="flex min-w-22 shrink-0 flex-col items-center rounded-xl bg-fill-1 px-3 py-2">
          <SpendFigure amount={amount} />
        </div>
      )}
    </section>
  );

  const closed = (
    <section
      aria-labelledby="policy-closed"
      className={wide ? "card pt-5 ps-6 pe-4 pb-4" : "card pt-4 ps-4 pe-2 pb-2.5"}
    >
      <div className="flex items-baseline gap-2 pe-2">
        <h2 id="policy-closed" className={cn("min-w-0 flex-1", heading)}>
          {t("company.policy.closed.title")}
        </h2>
        {wide ? (
          <span className="text-caption text-ink-3 tabular-nums compact:text-footnote">
            {t("company.policy.closed.count", {
              on: onTopics,
              count: draft.closedList.length,
            })}
          </span>
        ) : null}
      </div>
      <ul className={wide ? "mt-1.5" : "mt-1"}>
        {draft.closedList.map((item) => {
          const title = isBuiltInTopic(item.id)
            ? t(`company.policy.closed.topics.${item.id}.title`)
            : (item.text ?? "");
          return (
            <li
              key={item.id}
              id={`topic-${item.id}`}
              className={cn(
                "flex items-center gap-2 not-first:separator-t",
                wide ? "py-2.5" : "py-2",
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-subhead break-words compact:text-title">{title}</span>
                <span
                  className={cn(
                    "block text-footnote text-ink-2 compact:text-subhead",
                    !wide && "line-clamp-2",
                  )}
                >
                  {isBuiltInTopic(item.id)
                    ? t(`company.policy.closed.topics.${item.id}.detail`)
                    : t("company.policy.closed.own")}
                </span>
              </span>
              {isBuiltInTopic(item.id) || !canEdit ? null : (
                <IconButton
                  size="md"
                  name="remove-topic"
                  label={t("company.policy.closed.remove", { topic: title })}
                  onClick={() => change(removeTopic(draft, item.id))}
                  className="text-ink-3"
                >
                  <X strokeWidth={2} aria-hidden />
                </IconButton>
              )}
              <Switch
                checked={item.on}
                label={title}
                disabled={!canEdit}
                onCheckedChange={(on) => change(switchTopic(draft, item.id, on))}
              />
            </li>
          );
        })}
      </ul>
      {canEdit ? (
        <div className="flex gap-2 pt-3 pe-2 hairline-t">
          <label htmlFor={topicField} className="sr-only">
            {t("company.policy.closed.addLabel")}
          </label>
          <Input
            id={topicField}
            name="topic"
            value={topic}
            maxLength={200}
            placeholder={t("company.policy.closed.addPlaceholder")}
            onChange={(event) => setTopic(event.target.value)}
            onKeyDown={onTopicKey}
            className="h-11 flex-1 rounded-xl bg-fill-1 compact:h-9"
          />
          <Button
            name="add-topic"
            onClick={onAdd}
            disabled={!topic.trim()}
            icon={<Plus strokeWidth={2.25} aria-hidden />}
          >
            {t("company.policy.closed.add")}
          </Button>
        </div>
      ) : null}
      <p className="mt-2.5 me-2 text-caption text-ink-3 compact:text-footnote">
        {tooLong ? (
          <span role="alert" className="text-danger">
            {t("company.policy.closed.tooLong", tooLong)}
          </span>
        ) : (
          t("company.policy.closed.chars", { used: view.chars, max: POLICY_MAX_CHARS })
        )}
      </p>
    </section>
  );

  const choice = <T extends string>({
    id,
    section,
    title,
    question,
    legend,
    value,
    options,
    onChange,
    footer,
    disabled = false,
  }: {
    id: string;
    section: string;
    title: string;
    question: string;
    legend: string;
    value: T;
    options: { value: T; label: string; name: string }[];
    onChange: (value: T) => void;
    footer: string;
    disabled?: boolean;
  }) => (
    <section aria-labelledby={id} data-section={section} className={card}>
      <h2 id={id} className={heading}>
        {title}
      </h2>
      <p className="mt-0.5 mb-2.5 text-footnote compact:mb-3 compact:text-subhead">{question}</p>
      <fieldset disabled={!canEdit || disabled} className="min-w-0 disabled:opacity-60">
        <Segmented legend={legend} value={value} options={options} onChange={onChange} />
      </fieldset>
      <p className={cn("mt-2.5 compact:mt-3", note)}>{footer}</p>
    </section>
  );
  const advice = choice({
    id: "policy-advice",
    section: "advice",
    title: t("company.policy.advice.title"),
    question: t("company.policy.advice.question"),
    legend: t("company.policy.advice.question"),
    value: draft.advice,
    options: ADVICE.map((level) => ({
      value: level,
      label: t(`company.policy.advice.${level}`),
      name: t(`company.policy.advice.${level}Name`),
    })),
    onChange: (value) => change({ ...draft, advice: value }),
    footer: t(`company.policy.advice.${draft.advice}Footer`),
  });
  const safety = choice({
    id: "policy-safety",
    section: "safety",
    title: t("company.policy.safety.title"),
    question: t("company.policy.safety.approvals"),
    legend: t("company.policy.safety.approvals"),
    value: draft.approvalMode,
    options: MODES.map((mode) => ({
      value: mode,
      label: t(`company.policy.safety.${mode}`),
      name: t(`company.policy.safety.${mode}Name`),
    })),
    onChange: (value) => change({ ...draft, approvalMode: value }),
    footer: t("company.policy.safety.approvalsFooter", { mode: draft.approvalMode }),
  });
  const toggles = (
    <>
      <ToggleCard
        id="file-snapshots"
        heading={t("company.policy.snapshots.heading")}
        title={t("company.policy.snapshots.title")}
        footer={t("company.policy.snapshots.footer")}
        checked={draft.fileSnapshots}
        disabled={!canEdit}
        onChange={(fileSnapshots) => change({ ...draft, fileSnapshots })}
        wide={wide}
      />
      <ToggleCard
        id="hold-sends"
        heading={t("company.policy.sends.heading")}
        title={t("company.policy.sends.title")}
        footer={t("company.policy.sends.footer")}
        checked={draft.holdSends}
        disabled={!canEdit}
        onChange={(holdSends) => change({ ...draft, holdSends })}
        wide={wide}
      />
      {choice({
        id: "own-computer",
        section: "work-place",
        title: t("company.policy.ownComputer.heading"),
        question: t("company.policy.ownComputer.question"),
        legend: t("company.policy.ownComputer.question"),
        value: ownComputer.value,
        options: workPlaceValueSchema.options.map((value) => ({
          value,
          label: t(`company.policy.ownComputer.choice.${value}`),
          name: t(`company.policy.ownComputer.choice.${value}Name`),
        })),
        onChange: ownComputer.set,
        footer: `${t(`company.policy.ownComputer.choice.${ownComputer.value}Footer`)} ${t("company.policy.ownComputer.saved")}`,
        disabled: !ownComputer.known || ownComputer.busy,
      })}
      {ownComputer.warning(canEdit)}
      {ownComputer.sheet}
    </>
  );

  const reserve = choice({
    id: "policy-reserve",
    section: "reserve",
    title: t("company.policy.reserve.title"),
    question: t("company.policy.reserve.question"),
    legend: t("company.policy.reserve.question"),
    value: String(draft.planReserve),
    options: PLAN_RESERVES.map((percent) => ({
      value: String(percent),
      label: percent === 0 ? t("company.policy.reserve.none") : numbers.percent(percent),
      name: percent === 0 ? t("company.policy.reserve.none") : numbers.percent(percent),
    })),
    onChange: (value) =>
      change({
        ...draft,
        planReserve: PLAN_RESERVES.find((percent) => String(percent) === value) ?? 0,
      }),
    footer: t(
      draft.planReserve === 0
        ? "company.policy.reserve.noneFooter"
        : "company.policy.reserve.footer",
      { percent: numbers.percent(draft.planReserve) },
    ),
  });

  const groupTitle = (each: Group) =>
    each === "work"
      ? t("company.policy.groups.work")
      : each === "levels"
        ? t("company.policy.levels.title")
        : each === "closed"
          ? t("company.policy.closed.title")
          : t("company.policy.safety.title");
  const groupMeta = (each: Group) => {
    if (each === "levels") return t("company.policy.groups.levelsMeta", { limit: amount });
    if (each === "closed") return t("company.policy.groups.closedMeta", { count: onTopics });
    if (each === "work")
      return t("company.policy.groups.workMeta", {
        advice: t(`company.policy.advice.${draft.advice}`),
      });
    return t("company.policy.groups.safetyMeta", {
      mode: t(`company.policy.safety.${draft.approvalMode}`),
    });
  };
  const nextGroup = GROUPS[GROUPS.indexOf(group) + 1];

  const saveButton = (
    <Button
      variant="primary"
      type="submit"
      form="policy"
      disabled={!changed || cents === null}
      busy={save.isPending}
    >
      {save.isPending ? t("company.policy.saving") : t("company.policy.save")}
    </Button>
  );

  return (
    <Page
      title={t("company.policy.title")}
      intro={wide ? t("company.policy.intro") : `${t("company.policy.introShort")} ${changedLine}`}
      back={{ to: "/company" }}
      width={wide ? "wide" : "column"}
      actions={
        wide || !canEdit ? undefined : (
          <Link
            to="/settings/changes"
            aria-label={t("company.policy.changes")}
            title={t("company.policy.changes")}
            className={iconButtonVariants({ variant: "raised" })}
          >
            <History aria-hidden />
          </Link>
        )
      }
      aside={
        wide ? (
          <>
            <span
              role="status"
              data-policy-status={changed ? "unsaved" : saved ? "saved" : "settled"}
              className="max-w-75 text-end text-footnote text-ink-2 compact:text-subhead"
            >
              {status}
            </span>
            {canEdit ? saveButton : null}
          </>
        ) : undefined
      }
    >
      <form id="policy" onSubmit={onSave}>
        {wide ? (
          <div className="grid grid-cols-[13.5rem_minmax(0,1fr)] items-start gap-4 min-[1280px]:grid-cols-[13.5rem_minmax(0,1fr)_18.75rem]">
            <nav
              aria-label={t("company.policy.groups.label")}
              className="card flex flex-col gap-0.5 p-1.5"
            >
              {GROUPS.map((each) => (
                <button
                  key={each}
                  type="button"
                  data-group={each}
                  aria-current={each === group ? "true" : undefined}
                  data-current={each === group || undefined}
                  onClick={() => setGroup(each)}
                  className="flex min-h-14 w-full items-center gap-2.5 rounded-2xl px-2.5 py-2 text-start transition-colors hover:bg-fill-1 focus-visible:-outline-offset-2 data-current:bg-fill-1"
                >
                  <IconDisc icon={GROUP_ICONS[each]} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-subhead font-medium compact:text-body">
                      {groupTitle(each)}
                    </span>
                    <span className="truncate text-caption text-ink-3 compact:text-footnote">
                      {groupMeta(each)}
                    </span>
                  </span>
                </button>
              ))}
            </nav>
            <div className="flex min-w-0 flex-col gap-3">
              {group === "levels" ? (
                <>
                  {levels}
                  {spendCard}
                  {reserve}
                </>
              ) : group === "closed" ? (
                closed
              ) : group === "work" ? (
                advice
              ) : (
                <>
                  {safety}
                  {toggles}
                </>
              )}
              {nextGroup ? (
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={() => setGroup(nextGroup)}
                  className="self-end text-ink-2"
                >
                  {t("company.policy.next", { title: groupTitle(nextGroup) })}
                  <ChevronRight aria-hidden />
                </Button>
              ) : null}
            </div>
            <RecentChanges
              id="policy-history"
              title={t("company.policy.history")}
              link={t("company.policy.all")}
              subjects={PAGE_CHANGES}
              lead={
                reach ? (
                  <>
                    <span
                      aria-hidden
                      className={cn(
                        "size-1.75 flex-none rounded-full",
                        everyBot ? "bg-success" : "bg-warning",
                      )}
                    />
                    <span data-policy-reach>{reach}</span>
                  </>
                ) : null
              }
            />
          </div>
        ) : (
          <div className="space-y-3">
            {levels}
            {spendCard}
            {reserve}
            {closed}
            {advice}
            {safety}
            {toggles}
            {canEdit && (changed || saved) ? (
              <div className="sticky bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-10 flex min-h-15 items-center gap-2 rounded-full bg-elevated py-2 ps-4.5 pe-2 shadow-float">
                <span role="status" className="min-w-0 flex-1 text-footnote">
                  {status}
                </span>
                {changed ? (
                  <>
                    <Button onClick={discard}>{t("company.policy.discard")}</Button>
                    {saveButton}
                  </>
                ) : (
                  <Button
                    data-action="undo-policy"
                    busy={undoChange.isPending}
                    disabled={!latest?.undoable}
                    onClick={undo}
                  >
                    {t("company.policy.undo")}
                  </Button>
                )}
              </div>
            ) : null}
            <Sheet
              open={editing === "act" || editing === "record"}
              onOpenChange={(open) => (open ? null : setEditing(null))}
              title={
                editing === "record"
                  ? t("company.policy.levels.record")
                  : t("company.policy.levels.act")
              }
              description={t("company.policy.levels.footer")}
              footer={<DoneButton onClick={() => setEditing(null)} />}
            >
              {editing === "act" || editing === "record" ? (
                <Textarea
                  name={`level-${editing}`}
                  aria-label={
                    editing === "record"
                      ? t("company.policy.levels.record")
                      : t("company.policy.levels.act")
                  }
                  rows={4}
                  maxLength={300}
                  value={levelText(editing) ?? ""}
                  placeholder={t(`company.policy.levels.${editing}Default`)}
                  onChange={(event) => change(setLevel(draft, editing, event.target.value))}
                  className="block bg-fill-1"
                />
              ) : null}
            </Sheet>
            <Sheet
              open={editing === "spend"}
              onOpenChange={(open) => (open ? null : setEditing(null))}
              title={t("company.policy.spend.title")}
              description={t("company.policy.spend.footer")}
              footer={<DoneButton onClick={() => setEditing(null)} />}
            >
              <label htmlFor={spendField} className="mb-1.5 block text-footnote text-ink-2">
                {t("company.policy.spend.label")}
                <span className="sr-only">, {t("company.policy.spend.currency")}</span>
              </label>
              <SpendInput
                id={spendField}
                errorId={spendError}
                value={spend}
                invalid={cents === null}
                disabled={!canEdit}
                onChange={(value) => {
                  setTooLong(null);
                  setSpend(value);
                }}
                full
              />
              {cents === null ? (
                <p id={spendError} className="mt-1.5 text-footnote text-danger">
                  {t("company.policy.spend.invalid")}
                </p>
              ) : null}
            </Sheet>
          </div>
        )}
      </form>
    </Page>
  );
}

const GROUP_ICONS: Record<Group, LucideIcon> = {
  levels: Scale,
  closed: Inbox,
  work: MessageSquare,
  safety: Shield,
};
const LEVEL_ICONS: Record<Level, LucideIcon> = { act: Zap, record: FileText };

/** Whose words a level uses: the company's own, or Novogent's until it writes some. */
function LevelSource({ own }: { own: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="text-caption text-ink-3 compact:text-footnote">
      {own ? t("company.policy.levels.ownWords") : t("company.policy.levels.novogentWords")}
    </span>
  );
}

/** A decision level wide: its name and whose words it uses over the field that holds them. */
function LevelField({
  level,
  value,
  disabled,
  onChange,
}: {
  level: Level;
  value: string;
  disabled: boolean;
  onChange: (text: string) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="mt-4" data-level={level}>
      <div className="flex items-center gap-2.5">
        <IconDisc icon={LEVEL_ICONS[level]} />
        <label htmlFor={id} className="min-w-0 flex-1 text-subhead font-medium compact:text-title">
          {t(`company.policy.levels.${level}`)}
        </label>
        <LevelSource own={value.trim() !== ""} />
      </div>
      <Textarea
        id={id}
        name={`level-${level}`}
        rows={2}
        maxLength={300}
        value={value}
        disabled={disabled}
        placeholder={t(`company.policy.levels.${level}Default`)}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 block min-h-0 rounded-xl bg-fill-1 px-3.5 py-2.5 text-subhead compact:min-h-0 compact:py-2.5 compact:text-body"
      />
    </div>
  );
}

/** A decision level on a phone: its words to read, opening them to change for the owner. */
function LevelLine({
  level,
  own,
  onEdit,
}: {
  level: Level;
  own: string | null;
  onEdit: (() => void) | null;
}) {
  const { t } = useTranslation();
  const body = (
    <>
      <IconDisc icon={LEVEL_ICONS[level]} />
      <span className="min-w-0 flex-1 text-start">
        <span className="block text-subhead font-medium">
          {t(`company.policy.levels.${level}`)}
        </span>
        <span className="mt-0.5 line-clamp-2 text-footnote text-ink-2">
          {own ?? t(`company.policy.levels.${level}Default`)}
        </span>
        <span className="mt-0.5 block">
          <LevelSource own={own !== null} />
        </span>
      </span>
    </>
  );
  return (
    <li className="not-first:separator-t" data-level={level}>
      {onEdit ? (
        <button
          type="button"
          data-edit={`level-${level}`}
          onClick={onEdit}
          className="flex w-full gap-3 py-2.5 focus-visible:-outline-offset-2"
        >
          {body}
        </button>
      ) : (
        <div className="flex gap-3 py-2.5">{body}</div>
      )}
    </li>
  );
}

function SpendFigure({ amount }: { amount: string }) {
  const { t } = useTranslation();
  return (
    <>
      <span className="font-heading text-large tabular-nums">{amount}</span>{" "}
      <span className="text-caption text-ink-3">{t("company.policy.spend.perDecision")}</span>
    </>
  );
}

/** The limit per decision in dollars, as the person types it. */
function SpendInput({
  id,
  errorId,
  value,
  invalid,
  disabled,
  onChange,
  full = false,
}: {
  id: string;
  errorId: string;
  value: string;
  invalid: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
  full?: boolean;
}) {
  return (
    <span className="relative block">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 start-3.5 flex items-center text-body text-ink-2"
      >
        $
      </span>
      <Input
        id={id}
        name="spend"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "h-11 rounded-xl bg-fill-1 ps-7.5 font-heading text-title tabular-nums compact:h-11",
          full ? "w-full" : "w-33",
        )}
      />
    </span>
  );
}

/** A safety setting with its switch: a caption naming what it is about, then what it does. */
function ToggleCard({
  id,
  heading: caption,
  title,
  footer,
  checked,
  disabled,
  onChange,
  wide,
}: {
  id: string;
  heading: string;
  title: string;
  footer: ReactNode;
  checked: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
  wide: boolean;
}) {
  return (
    <section
      id={id}
      aria-label={caption}
      className={wide ? "card pt-4 ps-6 pe-4 pb-4.5" : "card pt-3.5 ps-4 pe-2 pb-4"}
    >
      <p className="text-caption text-ink-3 compact:text-footnote">{caption}</p>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-subhead compact:text-title">{title}</span>
        <Switch checked={checked} label={title} disabled={disabled} onCheckedChange={onChange} />
      </div>
      <p className={cn("mt-0.5 me-2", note)}>{footer}</p>
    </section>
  );
}

function DoneButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <Button variant="primary" size="lg" data-action="done" onClick={onClick}>
      {t("company.policy.done")}
    </Button>
  );
}
