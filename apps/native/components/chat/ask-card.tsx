import type { Ask, AskQuestion } from "@novogent/api/schemas/chat";
import { writtenOut } from "@novogent/api/schemas/written-out";
import {
  approvalPreview,
  approvalReason,
  askNeed,
  questionsReady,
  receiptUndo,
  toggleChoice,
  type Receipt,
} from "@novogent/core";
import {
  answeredHere,
  answeredQuestion,
  answeredWords,
  askHeading,
  askLabel,
  endedWords,
  questionTitle,
  useAskAnswer,
  useTakeBack,
  valueAnswer,
  valueAskWords,
  waitsForManager,
  type RespondToAsk,
  type ValueAsk,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Icon, type IconTone } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Menu, type MenuAction } from "@novogent/ui-native/components/select";
import { Text } from "@novogent/ui-native/components/text";
import {
  Check,
  CircleSlash,
  Clock,
  Ellipsis,
  type LucideIcon,
  MessageSquareText,
  PenLine,
  X,
} from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { AskDone, AskFrame, AskTag, Rise, useBotSection } from "@/components/for-you/ask-card";
import { needKind } from "@/components/roster/row";
import { useKeptState } from "@/lib/kept-state";

import { MONO } from "./markdown";

export { answeredHere, askHeading, askLabel, useTakeBack };

type Answer = ReturnType<typeof useAskAnswer>["answer"];

/** A longer command or list folds to this many lines until the person opens it. */
const PREVIEW_LINES = 6;

/** What a field that takes a secret never does: suggest, correct, or offer it to a keyboard. */
export const SECRET_INPUT = {
  secureTextEntry: true,
  autoCorrect: false,
  spellCheck: false,
  autoCapitalize: "none",
  autoComplete: "off",
  textContentType: "none",
  importantForAutofill: "no",
} as const;

/**
 * A card for something the Bot waits on the person for, answered in place: in the chat, on For
 * you and in a group alike, in the drawn frame with the Bot's face, where it sits and the tag.
 */
export function AskCard({
  ask,
  botId,
  hue,
  botName,
  meta,
  onRespond,
  onStopAsking,
}: {
  ask: Ask;
  botId: string;
  hue: number;
  botName: string;
  /** Where the Bot sits and when it asked; its roster section when not given. */
  meta?: string;
  onRespond: RespondToAsk;
  /** Offered on an approval when this chat's ask-first state is known and can be switched. */
  onStopAsking?: () => void;
}) {
  const { t } = useTranslation();
  const section = useBotSection(botId);
  return (
    <Rise>
      <AskFrame
        label={askLabel(ask, botName, t)}
        ask={ask.kind}
        question={ask.kind === "question"}
        face={
          <BotFace
            botId={botId}
            hue={hue}
            size={ask.kind === "question" ? 28 : 40}
            state="waiting"
          />
        }
        name={botName}
        meta={meta ?? section ?? ""}
        kind={needKind(askNeed(ask))}
        text={askHeading(ask, botName, t)}
      >
        <AskBody ask={ask} botName={botName} onRespond={onRespond} onStopAsking={onStopAsking} />
      </AskFrame>
    </Rise>
  );
}

/**
 * What an ask takes to answer it, without its frame: the approval's command and answers, the
 * question's fields, or the field for a value. The ask card draws it in its frame, and For you
 * under the open ask's plate.
 */
export function AskBody({
  ask,
  botName,
  onRespond,
  onStopAsking,
}: {
  ask: Ask;
  botName: string;
  onRespond: RespondToAsk;
  onStopAsking?: () => void;
}) {
  const { busy, answer } = useAskAnswer(botName, onRespond);
  if (ask.kind === "approval")
    return (
      <ApprovalBody
        ask={ask}
        botName={botName}
        busy={busy}
        answer={answer}
        onStopAsking={onStopAsking}
      />
    );
  if (ask.kind === "question")
    return <QuestionBody ask={ask} botName={botName} busy={busy} answer={answer} />;
  return <ValueBody ask={ask} botName={botName} busy={busy} answer={answer} />;
}

/** The answers under an ask card's form, the main one first, stacked under a thumb. */
export function Buttons({ children }: { children: ReactNode }) {
  return <View className="mt-4 flex-col-reverse gap-2">{children}</View>;
}

/** What a Bot would run or read, in fixed-width letters on the sunken ground. */
function Preview({ children, more }: { children: string; more?: ReactNode }) {
  return (
    <View className="rounded-xl bg-sunken">
      <Text selectable size="footnote" style={MONO} className="px-3.5 py-2.5">
        {children}
      </Text>
      {more}
    </View>
  );
}

/** Why the person says no to each open approval, by the ask's id. */
const keptReason = new Map<string, string>();

function ApprovalBody({
  ask,
  botName,
  busy,
  answer,
  onStopAsking,
}: {
  ask: Extract<Ask, { kind: "approval" }>;
  botName: string;
  busy: string | null;
  answer: Answer;
  onStopAsking?: () => void;
}) {
  const { t } = useTranslation();
  const [unfolded, setUnfolded] = useState(false);
  const [reasoning, setReasoning] = useState(Boolean(keptReason.get(ask.id)));
  const [reason, setReason] = useKeptState(keptReason, ask.id, "");
  const [menu, setMenu] = useState(false);
  const preview = writtenOut(approvalPreview(ask) ?? "");
  const why = approvalReason(ask);
  const lines = preview.split("\n");
  const long = lines.length > PREVIEW_LINES;
  const offers = new Set(ask.choices);
  const choose = (choice: "once" | "session" | "always" | "deny", said?: string) =>
    void answer(
      choice,
      { kind: "approval", choice, ...(said ? { reason: said } : {}) },
      { kind: "approval", choice },
    );
  const more: MenuAction[] = [
    ...(offers.has("session")
      ? [{ label: t("asks.approval.session"), onPress: () => choose("session") }]
      : []),
    { label: t("asks.approval.denyWithReason"), onPress: () => setReasoning(true) },
    ...(onStopAsking ? [{ label: t("asks.stopAsking.action"), onPress: onStopAsking }] : []),
  ];
  return (
    <>
      {preview ? (
        <Preview
          more={
            long ? (
              <View className="items-start px-1.5 pb-1.5">
                <Button variant="quiet" size="sm" onPress={() => setUnfolded(!unfolded)}>
                  {unfolded ? t("asks.approval.showLess") : t("asks.approval.showMore")}
                </Button>
              </View>
            ) : null
          }
        >
          {long && !unfolded ? lines.slice(0, PREVIEW_LINES).join("\n") : preview}
        </Preview>
      ) : null}
      {why ? (
        <Text size="footnote" tone="ink-2" className="mt-2">
          {t("asks.approval.reason", { reason: why })}
        </Text>
      ) : null}
      {reasoning ? (
        <View className="mt-3">
          <Field
            label={t("asks.approval.reasonLabel", { name: botName })}
            placeholder={t("asks.approval.reasonPlaceholder")}
            value={reason}
            onChangeText={setReason}
            multiline
            maxLength={2000}
          />
          <Buttons>
            <Button disabled={busy !== null} onPress={() => setReasoning(false)}>
              {t("asks.notNow")}
            </Button>
            <Button
              testID="ask-deny-reason"
              variant="primary"
              busy={busy === "deny"}
              disabled={busy !== null}
              onPress={() => choose("deny", reason.trim() || undefined)}
            >
              {t("asks.approval.sendDeny")}
            </Button>
          </Buttons>
        </View>
      ) : (
        <Buttons>
          {offers.has("session") || onStopAsking ? (
            <View className="items-center">
              <IconButton
                testID="ask-more"
                icon={Ellipsis}
                variant="filled"
                label={t("asks.approval.more")}
                disabled={busy !== null}
                onPress={() => setMenu(true)}
              />
              <Menu
                open={menu}
                onClose={() => setMenu(false)}
                title={t("asks.approval.more")}
                actions={more}
              />
            </View>
          ) : null}
          <Button
            testID="ask-deny"
            busy={busy === "deny"}
            disabled={busy !== null}
            onPress={() => choose("deny")}
          >
            {t("asks.approval.deny")}
          </Button>
          {offers.has("always") ? (
            <Button
              testID="ask-always"
              busy={busy === "always"}
              disabled={busy !== null}
              onPress={() => choose("always")}
            >
              {t("asks.approval.always")}
            </Button>
          ) : null}
          {offers.has("once") ? (
            <Button
              testID="ask-once"
              variant="primary"
              busy={busy === "once"}
              disabled={busy !== null}
              onPress={() => choose("once")}
            >
              {t("asks.approval.once")}
            </Button>
          ) : null}
        </Buttons>
      )}
    </>
  );
}

/** What the person picked and wrote for each open question, by the ask's id. */
const keptAnswers = new Map<string, Record<string, string>>();
const keptOther = new Map<string, Record<string, boolean>>();

function QuestionBody({
  ask,
  botName,
  busy,
  answer,
}: {
  ask: Extract<Ask, { kind: "question" }>;
  botName: string;
  busy: string | null;
  answer: Answer;
}) {
  const { t } = useTranslation();
  const [answers, setAnswers] = useKeptState(keptAnswers, ask.id, {});
  const [other, setOther] = useKeptState(keptOther, ask.id, {});
  const ready = questionsReady(ask.questions, answers);
  const several = ask.questions.length > 1;
  const send = (values: string[]) =>
    void answer(
      "send",
      {
        kind: "question",
        answers: Object.fromEntries(ask.questions.map((q, i) => [q.id, values[i] ?? ""])),
      },
      { kind: "question", answers: values },
    );
  // A lone question with one answer to pick goes the moment a choice is pressed.
  const lone = ask.questions.length === 1 ? ask.questions[0] : undefined;
  const oneTap =
    lone !== undefined && !lone.multiple && lone.choices.length > 0 && !(other[lone.id] ?? false);
  const skip = (
    <Button
      testID="ask-skip"
      variant={oneTap ? "quiet" : "secondary"}
      busy={busy === "skip"}
      disabled={busy !== null}
      onPress={() => void answer("skip", { kind: "dismiss" }, { kind: "declined" })}
    >
      {t("asks.question.skip")}
    </Button>
  );
  return (
    <>
      <View className="gap-4">
        {ask.questions.map((question, index) => (
          <QuestionField
            key={question.id}
            question={question}
            botName={botName}
            label={
              several
                ? `${t("asks.question.step", { current: index + 1, total: ask.questions.length })} · ${question.text}`
                : null
            }
            value={answers[question.id] ?? ""}
            other={other[question.id] ?? question.choices.length === 0}
            disabled={busy !== null}
            onOther={(value) => {
              setOther((all) => ({ ...all, [question.id]: value }));
              if (value) setAnswers((all) => ({ ...all, [question.id]: "" }));
            }}
            onChange={(value) => {
              setAnswers((all) => ({ ...all, [question.id]: value }));
              if (oneTap) send([value]);
            }}
          />
        ))}
      </View>
      {oneTap ? (
        <View className="mt-2 items-end">{skip}</View>
      ) : (
        <Buttons>
          {skip}
          <Button
            testID="ask-send"
            variant="primary"
            busy={busy === "send"}
            disabled={!ready || busy !== null}
            onPress={() => send(ask.questions.map((q) => (answers[q.id] ?? "").trim()))}
          >
            {t("asks.question.send")}
          </Button>
        </Buttons>
      )}
    </>
  );
}

function QuestionField({
  question,
  botName,
  label,
  value,
  other,
  disabled,
  answered = false,
  onOther,
  onChange,
}: {
  question: AskQuestion;
  botName: string;
  label: string | null;
  value: string;
  other: boolean;
  disabled: boolean;
  /** Shown on an answered card: the picked choice stays, and nothing more can be written. */
  answered?: boolean;
  onOther: (value: boolean) => void;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const picked = new Set(
    question.multiple ? value.split(", ").filter(Boolean) : value ? [value] : [],
  );
  return (
    <View className="gap-2">
      {label ? (
        <Text size="subhead" strong>
          {label}
        </Text>
      ) : null}
      {question.choices.length > 0 ? (
        <View
          accessibilityRole={question.multiple ? undefined : "radiogroup"}
          accessibilityLabel={question.text}
          className="gap-2"
        >
          {question.choices.map((choice, index) => {
            const on = !other && picked.has(choice);
            const suggested = question.recommended === index;
            const suggests = t("asks.question.suggests", { name: botName });
            return (
              <Pressable
                key={choice}
                testID={answered ? undefined : `ask-choice-${index}`}
                accessibilityRole={question.multiple ? "checkbox" : "radio"}
                accessibilityState={{ checked: on, disabled }}
                accessibilityLabel={suggested ? `${choice}, ${suggests}` : choice}
                disabled={disabled}
                onPress={() => {
                  onOther(false);
                  onChange(
                    question.multiple ? toggleChoice(question, other ? "" : value, choice) : choice,
                  );
                }}
                className={`min-h-13 flex-row items-center gap-2.5 rounded-2xl border-[1.5px] px-3.5 ${
                  on ? "border-ink bg-elevated" : "border-transparent bg-fill-2"
                }`}
              >
                <View className="flex-1 items-start gap-1 py-3">
                  <Text>{choice}</Text>
                  {suggested ? <AskTag label={suggests} /> : null}
                </View>
                {on ? (
                  <View className="size-6 items-center justify-center rounded-full bg-accent">
                    <Icon icon={Check} size={14} tone="accent-ink" />
                  </View>
                ) : (
                  <View className="size-6 rounded-full border-[1.5px] border-line-strong" />
                )}
              </Pressable>
            );
          })}
          {answered ? null : (
            <Pressable
              testID="ask-write"
              accessibilityState={{ expanded: other, disabled }}
              accessibilityLabel={t("asks.question.write")}
              disabled={disabled}
              onPress={() => onOther(!other)}
              className="min-h-11 flex-row items-center gap-1.5 self-start px-1"
            >
              <Icon icon={PenLine} size={16} tone="ink-2" />
              <Text size="footnote" tone="ink-2">
                {t("asks.question.write")}
              </Text>
            </Pressable>
          )}
        </View>
      ) : null}
      {other ? (
        <Field
          testID="ask-answer"
          label={t("asks.question.typeAnswer")}
          value={value}
          onChangeText={onChange}
          multiline
          maxLength={10_000}
        />
      ) : null}
    </View>
  );
}

function ValueBody({
  ask,
  botName,
  busy,
  answer,
}: {
  ask: ValueAsk;
  botName: string;
  busy: string | null;
  answer: Answer;
}) {
  const { t } = useTranslation();
  // Kept only in this card while it is open; the value goes to Hermes in the answer and nowhere else.
  const [value, setValue] = useState("");
  const [identifier, setIdentifier] = useState("");
  const login = ask.kind === "login";
  const { label, note } = valueAskWords(ask, botName, t);
  const ready = value.trim().length > 0 && (!login || identifier.trim().length > 0);
  const skip = (
    <Button
      testID="ask-skip"
      busy={busy === "skip"}
      disabled={busy !== null}
      onPress={() => void answer("skip", { kind: "dismiss" }, { kind: "declined" })}
    >
      {t("asks.notNow")}
    </Button>
  );
  if (waitsForManager(ask))
    return (
      <>
        <Text testID="for-manager" size="subhead" tone="ink-2">
          {t("asks.secret.waitsForManager", { name: botName })}
        </Text>
        <Buttons>{skip}</Buttons>
      </>
    );
  const save = () => {
    if (!ready || busy !== null) return;
    const sent = valueAnswer(ask, value, identifier);
    setValue("");
    void answer("save", sent, { kind: "value" });
  };
  return (
    <>
      {ask.kind === "secret" && ask.prompt ? (
        <Text size="subhead" tone="ink-2" className="mb-2">
          {ask.prompt}
        </Text>
      ) : null}
      {ask.kind === "password" && ask.purpose === "sudo" && ask.detail ? (
        <View className="mb-2">
          <Preview>{writtenOut(ask.detail)}</Preview>
        </View>
      ) : null}
      {ask.kind === "code" ? (
        <Text size="subhead" tone="ink-2" className="mb-2">
          {ask.hint ?? t("asks.code.hint")}
        </Text>
      ) : null}
      <View className="gap-3">
        {login ? (
          <Field
            label={t("asks.login.identifier")}
            value={identifier}
            onChangeText={setIdentifier}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect={false}
          />
        ) : null}
        {ask.kind === "code" ? (
          <Field
            testID="ask-value"
            label={label}
            hint={note}
            value={value}
            onChangeText={setValue}
            onSubmitEditing={save}
            autoComplete="one-time-code"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="numeric"
          />
        ) : (
          <Field
            testID="ask-value"
            label={label}
            hint={note}
            value={value}
            onChangeText={setValue}
            onSubmitEditing={save}
            {...SECRET_INPUT}
            // A login the person saved on the phone may fill its own field.
            {...(login ? { autoComplete: "current-password", textContentType: "password" } : {})}
          />
        )}
      </View>
      <Buttons>
        {skip}
        <Button
          testID="ask-save"
          variant="primary"
          busy={busy === "save"}
          disabled={!ready || busy !== null}
          onPress={save}
        >
          {ask.kind === "code" ? t("asks.code.enter") : t("asks.secret.save")}
        </Button>
      </Buttons>
    </>
  );
}

/**
 * An ask answered here, closed to one line as the drawings do: what was done, what was asked, and
 * Undo while the answer can still be taken back (`answer`: its kept record). Taking it back tells
 * the Bot or takes an `always` approval off its allowlist; an approval that ran says it cannot.
 */
export function AnsweredAsk({
  ask,
  receipt,
  answer,
  botId,
  hue,
  botName,
  meta,
}: {
  ask: Ask;
  receipt: Receipt;
  answer: string | undefined;
  botId: string;
  hue: number;
  botName: string;
  /** Where the Bot sits and when it asked; its roster section when not given. */
  meta?: string;
}) {
  const { t } = useTranslation();
  const section = useBotSection(botId);
  const [back, setBack] = useState(false);
  const undo = receiptUndo(receipt);
  const takeBack = useTakeBack(() => setBack(true));
  const undoButton =
    !back && undo && answer ? (
      <Button testID="take-back" busy={takeBack.isPending} onPress={() => takeBack.mutate(answer)}>
        {t("asks.done.undo")}
      </Button>
    ) : null;
  // The drawn question card stays open on its answer, with what followed and Undo under it.
  if (ask.kind === "question" && receipt.kind === "question") {
    const rows = answeredQuestion(ask, receipt);
    const said = receipt.answers.filter(Boolean).join(" · ");
    return (
      <AskFrame
        question
        face={<BotFace botId={botId} hue={hue} size={28} state="done" />}
        name={botName}
        meta={meta ?? section ?? ""}
        kind="question"
        text={questionTitle(ask.questions, t)}
      >
        {rows ? (
          <QuestionField
            question={rows}
            botName={botName}
            label={null}
            value={receipt.answers[0] ?? ""}
            other={false}
            disabled
            answered
            onOther={() => undefined}
            onChange={() => undefined}
          />
        ) : null}
        <View className="mt-2.5 min-h-9 flex-row items-center gap-2.5">
          <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite" className="flex-1">
            {back
              ? t("asks.done.askAgain", { name: botName })
              : rows
                ? t("asks.done.sent")
                : t("asks.done.sentWith", { answer: said })}
          </Text>
          {undoButton}
        </View>
      </AskFrame>
    );
  }
  const { title, line } = answeredWords({ ask, receipt, botName, back }, t);
  return <AskDone botId={botId} hue={hue} title={title} line={line} action={undoButton} />;
}

function receiptIcon(receipt: Receipt): { icon: LucideIcon; tone: IconTone } {
  switch (receipt.kind) {
    case "approval":
      return receipt.choice === "deny"
        ? { icon: CircleSlash, tone: "ink-2" }
        : { icon: Check, tone: "success" };
    case "missed":
    case "expired":
      return { icon: Clock, tone: "ink-2" };
    case "instead":
      return { icon: MessageSquareText, tone: "ink-2" };
    case "declined":
      return { icon: X, tone: "ink-2" };
    case "question":
    case "value":
      return { icon: Check, tone: "success" };
  }
}

/** One quiet line where an ask was, once it ended without an answer here. */
export function AskReceipt({ ask, receipt }: { ask: Ask; receipt: Receipt }) {
  const { t } = useTranslation();
  const { asked, text } = endedWords(ask, receipt, t);
  return (
    <View accessible className="flex-row items-start gap-2">
      <View className="pt-0.5">
        <Icon {...receiptIcon(receipt)} size={16} />
      </View>
      <Text size="subhead" tone="ink-2" className="flex-1">
        {asked ? `${asked} · ${text}` : text}
      </Text>
    </View>
  );
}
