import { POLICY_MAX_CHARS, type PolicyView } from "@novogent/api/schemas/company";
import { workPlaceValueSchema } from "@novogent/api/schemas/work-place";
import { addTopic, isBuiltInTopic, removeTopic, setLevel, switchTopic } from "@novogent/core";
import {
  LEVEL_MAX,
  POLICY_PAGE_CHANGES,
  type PolicyChoice,
  type PolicyForm as Form,
  type PolicyLevel,
  type PolicySaved,
  TOPIC_MAX,
  useCompanyAutonomy,
  usePolicy,
  usePolicyChoices,
  usePolicyForm,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Icon } from "@novogent/ui-native/components/icon";
import { Page } from "@novogent/ui-native/components/page";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Loaded } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { FileText, History, type LucideIcon, Plus, User, X, Zap } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

import { RecentChanges, useUndoChange } from "@/components/company/changes";
import { SpendInput } from "@/components/company/spend-input";
import { useOwnComputerRule } from "@/components/company/work-place";
import { useRosterWords } from "@/components/roster/words";
import { useShell } from "@/components/shell/shell-context";
import { useRoomy } from "@/lib/device";
import { back, go } from "@/lib/go";

/**
 * The operating policy every Bot works under (plan 5.4): who decides what, the spending limit,
 * what always goes to a person, how Bots work together and the safety settings. The superadmin
 * edits it; everyone reads it.
 */
export default function PolicyRoute() {
  const { t } = useTranslation();
  const { view, canEdit, saved, onSaved } = usePolicy();
  if (view.data)
    return (
      // A saved change from elsewhere starts the form again from what is saved.
      <PolicyForm
        key={view.data.updatedAt ?? "defaults"}
        view={view.data}
        canEdit={canEdit}
        saved={saved}
        onSaved={onSaved}
      />
    );
  return (
    <Page
      title={t("company.policy.title")}
      intro={t("company.policy.intro")}
      onBack={() => back("/company")}
    >
      <Loaded query={view} failed={t("company.policy.loadError")} rows={4}>
        {() => null}
      </Loaded>
    </Page>
  );
}

function PolicyForm({
  view,
  canEdit,
  saved,
  onSaved,
}: {
  view: PolicyView;
  canEdit: boolean;
  saved: string | null;
  onSaved: (saved: PolicySaved | null) => void;
}) {
  const { t } = useTranslation();
  const { wide } = useShell();
  const roomy = useRoomy();
  const words = useRosterWords();
  const form = usePolicyForm({
    view,
    canEdit,
    saved,
    onSaved,
    undo: useUndoChange(),
    time: words.time,
  });
  const { draft, change, reach } = form;
  const choices = usePolicyChoices(form);
  const autonomy = useCompanyAutonomy();

  const parts = (
    <>
      <Choice {...autonomy} canEdit={canEdit && autonomy.ready} />
      <Levels form={form} canEdit={canEdit} />
      <SpendLimit form={form} canEdit={canEdit} />
      <Choice {...choices.reserve} canEdit={canEdit} />
      <ClosedList form={form} canEdit={canEdit} used={view.chars} />
      <Choice {...choices.advice} canEdit={canEdit} />
      <Choice {...choices.safety} canEdit={canEdit} />
      <Toggle
        id="file-snapshots"
        heading={t("company.policy.snapshots.heading")}
        title={t("company.policy.snapshots.title")}
        footer={t("company.policy.snapshots.footer")}
        checked={draft.fileSnapshots}
        disabled={!canEdit}
        onChange={(fileSnapshots) => change({ ...draft, fileSnapshots })}
      />
      <Toggle
        id="hold-sends"
        heading={t("company.policy.sends.heading")}
        title={t("company.policy.sends.title")}
        footer={t("company.policy.sends.footer")}
        checked={draft.holdSends}
        disabled={!canEdit}
        onChange={(holdSends) => change({ ...draft, holdSends })}
      />
      <OwnComputer canEdit={canEdit} />
    </>
  );
  const history = wide ? (
    <RecentChanges
      id="policy-history"
      title={t("company.policy.history")}
      subjects={POLICY_PAGE_CHANGES}
      lead={
        reach ? (
          <View className="flex-row items-center gap-1.5">
            <View
              className={`size-1.75 rounded-full ${reach.everyBot ? "bg-success" : "bg-warning"}`}
            />
            <Text size="footnote" tone="ink-2" className="flex-1">
              {reach.text}
            </Text>
          </View>
        ) : undefined
      }
    />
  ) : null;

  return (
    <Page
      title={t("company.policy.title")}
      intro={`${t("company.policy.introShort")} ${form.changedLine}`}
      onBack={() => back("/company")}
      full={roomy}
      actions={
        canEdit ? (
          <IconButton
            testID="policy-changes"
            icon={History}
            variant="raised"
            label={t("company.policy.changes")}
            onPress={() => go("/settings/changes")}
          />
        ) : undefined
      }
      footer={canEdit && (form.changed || saved) ? <SaveBar form={form} /> : undefined}
    >
      {roomy && canEdit ? (
        <View className="flex-row items-start gap-4">
          <View className="flex-1 gap-3">{parts}</View>
          <View className="w-88">{history}</View>
        </View>
      ) : (
        <>
          {parts}
          {history}
        </>
      )}
    </Page>
  );
}

/** What is not saved yet with Discard and Save, or how the last save went with its Undo. */
function SaveBar({ form }: { form: Form }) {
  const { t } = useTranslation();
  const { undo } = form;
  return (
    <View
      testID={form.changed ? "policy-unsaved" : "policy-saved"}
      className="min-h-15 flex-row flex-wrap items-center gap-2 rounded-3xl bg-elevated py-2 ps-4.5 pe-2 shadow-card"
    >
      <Text size="footnote" accessibilityLiveRegion="polite" className="min-w-24 flex-1">
        {form.status}
      </Text>
      {form.changed ? (
        <>
          <Button testID="discard-policy" onPress={form.discard}>
            {t("company.policy.discard")}
          </Button>
          <Button
            testID="save-policy"
            variant="primary"
            disabled={!form.ready}
            busy={form.saving}
            onPress={form.save}
          >
            {t(form.saving ? "company.policy.saving" : "company.policy.save")}
          </Button>
        </>
      ) : (
        <Button testID="undo-policy" busy={undo.busy} disabled={!undo.possible} onPress={undo.run}>
          {t("company.policy.undo")}
        </Button>
      )}
    </View>
  );
}

function Part({
  title,
  note,
  testID,
  children,
}: {
  title: string;
  note?: string;
  testID?: string;
  children: ReactNode;
}) {
  return (
    <View testID={testID} className="gap-2.5 rounded-3xl bg-elevated p-4 shadow-card">
      <View className="gap-0.5">
        <Text size="title" accessibilityRole="header">
          {title}
        </Text>
        {note ? (
          <Text size="footnote" tone="ink-2">
            {note}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Disc({ icon }: { icon: LucideIcon }) {
  return (
    <View className="size-9 items-center justify-center rounded-full bg-fill-1">
      <Icon icon={icon} />
    </View>
  );
}

function LevelLine({
  icon,
  title,
  words,
  source,
}: {
  icon: LucideIcon;
  title: string;
  words: string;
  source?: string;
}) {
  return (
    <>
      <Disc icon={icon} />
      <View className="flex-1 gap-0.5">
        <Text size="subhead" strong>
          {title}
        </Text>
        <Text size="footnote" tone="ink-2">
          {words}
        </Text>
        {source ? (
          <Text size="caption" tone="ink-3">
            {source}
          </Text>
        ) : null}
      </View>
    </>
  );
}

const LEVELS: readonly { level: PolicyLevel; icon: LucideIcon }[] = [
  { level: "act", icon: Zap },
  { level: "record", icon: FileText },
];

/** Who decides what: the two levels Bots decide at, whose words the owner changes in a sheet. */
function Levels({ form, canEdit }: { form: Form; canEdit: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PolicyLevel>("act");
  const { draft, change } = form;
  const line = "flex-row items-start gap-3 py-2.5";
  return (
    <Part testID="policy-levels" title={t("company.policy.levels.title")}>
      <View>
        {LEVELS.map(({ level, icon }) => {
          const own = draft.levels[level];
          const title = t(`company.policy.levels.${level}`);
          const words = own ?? t(`company.policy.levels.${level}Default`);
          const source = t(
            own === null ? "company.policy.levels.novogentWords" : "company.policy.levels.ownWords",
          );
          const body = <LevelLine icon={icon} title={title} words={words} source={source} />;
          return (
            <View key={level}>
              {canEdit ? (
                <Pressable
                  testID={`edit-level-${level}`}
                  accessibilityLabel={[title, words, source].join(", ")}
                  onPress={() => {
                    setEditing(level);
                    setOpen(true);
                  }}
                  className={line}
                >
                  {body}
                </Pressable>
              ) : (
                <View className={line}>{body}</View>
              )}
              <View className="h-px bg-line" />
            </View>
          );
        })}
        <View className={line}>
          <LevelLine
            icon={User}
            title={t("company.policy.levels.person")}
            words={t("company.policy.levels.personDetail")}
          />
        </View>
      </View>
      <DoneSheet
        open={open}
        onClose={() => setOpen(false)}
        title={t(`company.policy.levels.${editing}`)}
        lead={t("company.policy.levels.footer")}
      >
        <Field
          testID={`level-${editing}`}
          label={t(`company.policy.levels.${editing}`)}
          multiline
          maxLength={LEVEL_MAX}
          value={draft.levels[editing] ?? ""}
          placeholder={t(`company.policy.levels.${editing}Default`)}
          onChangeText={(text) => change(setLevel(draft, editing, text))}
        />
      </DoneSheet>
    </Part>
  );
}

/** A sheet that changes the page's draft as the person types, so its button only closes it. */
function DoneSheet({
  open,
  onClose,
  title,
  lead,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  lead: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <Button testID="done" variant="primary" size="lg" onPress={onClose}>
          {t("company.policy.done")}
        </Button>
      }
    >
      <View className="gap-4 px-5">
        <Text size="subhead" tone="ink-2">
          {lead}
        </Text>
        {children}
      </View>
    </Sheet>
  );
}

/** What a Bot may spend on one decision, which the owner changes in a sheet. */
function SpendLimit({ form, canEdit }: { form: Form; canEdit: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { spend, amount } = form;
  const box = "min-w-22 items-center rounded-xl bg-fill-1 px-3 py-2";
  const figure = (
    <>
      <Text size="large" className="tabular-nums">
        {amount}
      </Text>
      <Text size="caption" tone="ink-3">
        {t("company.policy.spend.perDecision")}
      </Text>
    </>
  );
  const invalid = t("company.policy.spend.invalid");
  const name = `${t("company.policy.spend.label")}, ${t("company.policy.spend.currency")}`;
  return (
    <View
      testID="policy-spend"
      className="flex-row flex-wrap items-center gap-3.5 rounded-3xl bg-elevated p-4 shadow-card"
    >
      <View className="min-w-40 flex-1 gap-0.5">
        <Text size="title" accessibilityRole="header">
          {t("company.policy.spend.title")}
        </Text>
        <Text size="footnote" tone="ink-2">
          {t("company.policy.spend.footer")}
        </Text>
      </View>
      {canEdit ? (
        <Pressable
          testID="edit-spend"
          accessibilityLabel={t("company.policy.spend.change", { amount })}
          onPress={() => setOpen(true)}
          className={box}
        >
          {figure}
        </Pressable>
      ) : (
        <View accessible className={box}>
          {figure}
        </View>
      )}
      <DoneSheet
        open={open}
        onClose={() => setOpen(false)}
        title={t("company.policy.spend.title")}
        lead={t("company.policy.spend.footer")}
      >
        <View className="gap-1.5">
          <Text size="footnote" tone="ink-2">
            {t("company.policy.spend.label")}
          </Text>
          <SpendInput
            id="spend-limit"
            label={spend.invalid ? `${name}, ${invalid}` : name}
            value={spend.text}
            invalid={spend.invalid}
            onChange={spend.set}
            full
          />
          {spend.invalid ? (
            <Text testID="problem" size="footnote" tone="danger" accessibilityLiveRegion="polite">
              {invalid}
            </Text>
          ) : null}
        </View>
      </DoneSheet>
    </View>
  );
}

/** What always goes to a person: the built-in topics, each switched, and the company's own. */
function ClosedList({ form, canEdit, used }: { form: Form; canEdit: boolean; used: number }) {
  const { t } = useTranslation();
  const [topic, setTopic] = useState("");
  const { draft, change, tooLong } = form;
  const add = () => {
    if (!topic.trim()) return;
    change(addTopic(draft, topic));
    setTopic("");
  };
  return (
    <Part
      testID="policy-closed"
      title={t("company.policy.closed.title")}
      note={t("company.policy.closed.count", {
        on: form.topicsOn,
        count: draft.closedList.length,
      })}
    >
      <View>
        {draft.closedList.map(({ id, text, on }, index) => {
          const builtIn = isBuiltInTopic(id);
          const title = builtIn ? t(`company.policy.closed.topics.${id}.title`) : (text ?? "");
          return (
            <View key={id}>
              {index > 0 ? <View className="h-px bg-line" /> : null}
              <View testID={`topic-${id}`} className="min-h-12 flex-row items-center gap-2 py-2">
                <View className="flex-1">
                  <Text size="subhead">{title}</Text>
                  <Text size="footnote" tone="ink-2">
                    {builtIn
                      ? t(`company.policy.closed.topics.${id}.detail`)
                      : t("company.policy.closed.own")}
                  </Text>
                </View>
                {builtIn || !canEdit ? null : (
                  <IconButton
                    testID={`remove-topic-${id}`}
                    icon={X}
                    label={t("company.policy.closed.remove", { topic: title })}
                    onPress={() => change(removeTopic(draft, id))}
                  />
                )}
                <Switch
                  checked={on}
                  label={title}
                  disabled={!canEdit}
                  onCheckedChange={(next) => change(switchTopic(draft, id, next))}
                />
              </View>
            </View>
          );
        })}
      </View>
      {canEdit ? (
        <View className="gap-2">
          <Field
            testID="new-topic"
            label={t("company.policy.closed.addLabel")}
            value={topic}
            maxLength={TOPIC_MAX}
            placeholder={t("company.policy.closed.addPlaceholder")}
            onChangeText={setTopic}
            submitBehavior="submit"
            returnKeyType="done"
            onSubmitEditing={add}
          />
          <Button testID="add-topic" icon={Plus} disabled={!topic.trim()} onPress={add}>
            {t("company.policy.closed.add")}
          </Button>
        </View>
      ) : null}
      <Text
        size="footnote"
        tone={tooLong ? "danger" : "ink-3"}
        accessibilityRole={tooLong ? "alert" : undefined}
        accessibilityLiveRegion={tooLong ? "assertive" : undefined}
      >
        {tooLong
          ? t("company.policy.closed.tooLong", tooLong)
          : t("company.policy.closed.chars", { used, max: POLICY_MAX_CHARS })}
      </Text>
    </Part>
  );
}

/** One of the few-way choices; whoever may not change it reads the chosen one. */
function Choice({
  id,
  title,
  question,
  value,
  options,
  onChange,
  footer,
  canEdit,
  still = false,
}: PolicyChoice & {
  canEdit: boolean;
  /** Takes no press for a moment, while its change is on its way or its state is not known. */
  still?: boolean;
}) {
  const chosen = options.find((option) => option.value === value);
  return (
    <Part testID={id} title={title} note={question}>
      {canEdit ? (
        <View pointerEvents={still ? "none" : "auto"} className={still ? "opacity-60" : ""}>
          <Segmented legend={question} value={value} options={options} onChange={onChange} />
        </View>
      ) : (
        <Text strong>{chosen?.name}</Text>
      )}
      <Text size="footnote" tone="ink-2">
        {footer}
      </Text>
    </Part>
  );
}

/** A safety setting with its switch: a caption naming what it is about, then what it does. */
function Toggle({
  id,
  heading,
  title,
  footer,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  heading: string;
  title: string;
  footer: string;
  checked: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <View testID={id} className="gap-1 rounded-3xl bg-elevated p-4 shadow-card">
      <Text size="caption" tone="ink-3">
        {heading}
      </Text>
      <View className="flex-row items-center gap-2">
        <Text size="subhead" className="flex-1">
          {title}
        </Text>
        <Switch
          testID={`switch-${id}`}
          checked={checked}
          label={title}
          disabled={disabled}
          onCheckedChange={onChange}
        />
      </View>
      <Text size="footnote" tone="ink-2">
        {footer}
      </Text>
    </View>
  );
}

/** Whether Bots may work on people's own computers; it saves by itself, apart from the draft. */
function OwnComputer({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation();
  const rule = useOwnComputerRule();
  return (
    <>
      <Choice
        id="own-computer"
        title={t("company.policy.ownComputer.heading")}
        question={t("company.policy.ownComputer.question")}
        value={rule.value}
        options={workPlaceValueSchema.options.map((value) => ({
          value,
          label: t(`company.policy.ownComputer.choice.${value}`),
          name: t(`company.policy.ownComputer.choice.${value}Name`),
        }))}
        onChange={(value) => rule.set(workPlaceValueSchema.parse(value))}
        footer={`${t(`company.policy.ownComputer.choice.${rule.value}Footer`)} ${t("company.policy.ownComputer.saved")}`}
        canEdit={canEdit}
        still={!rule.known || rule.busy}
      />
      {rule.warning(canEdit)}
      {rule.sheet}
    </>
  );
}
