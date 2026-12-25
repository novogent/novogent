import { writtenOut } from "@novogent/api/schemas/written-out";
import type { Ask, AskQuestion } from "@novogent/api/schemas/chat";
import {
  approvalPreview,
  approvalReason,
  askNeed,
  PREVIEW_LINES,
  questionsReady,
  receiptUndo,
  toggleChoice,
  answeredCard,
  readableAnswer,
  withFiles,
  type Receipt,
} from "@novogent/core";
import {
  answeredHere,
  answeredQuestion,
  answeredWords,
  askHeading,
  askLabel,
  askPlace,
  endedWords,
  questionTitle,
  useAnswerDraft,
  useAnswerFiles,
  useAskAnswer,
  useTakeBack,
  valueAnswer,
  valueAskWords,
  waitsForManager,
  type AnswerPlace,
  type FieldFiles,
  type RespondToAsk,
  type Written,
  type ValueAsk,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, iconButtonVariants } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { Check, CircleSlash, Clock, Ellipsis, MessageSquareText, PenLine, X } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import {
  ASK_BUTTON,
  AskDone,
  AskFrame,
  AskTag,
  useBotSection,
} from "@/components/for-you/ask-card";
import { needKind } from "@/components/roster/row";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/shell/menu";

import { AnswerWords } from "./answer-words";

export { answeredHere, askHeading, askLabel, useTakeBack };

type Answer = ReturnType<typeof useAskAnswer>["answer"];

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
  topic,
  onRespond,
  onStopAsking,
}: {
  ask: Ask;
  botId: string;
  hue: number;
  botName: string;
  /** Where the Bot sits and when it asked; its roster section when not given. */
  meta?: string;
  /** The topic it asks in, null in the Bot Chat; an answer begun there is kept on this device. */
  topic?: string | null | undefined;
  onRespond: RespondToAsk;
  /** Offered on an approval when this chat's ask-first state is known and can be switched. */
  onStopAsking?: () => void;
}) {
  const { t } = useTranslation();
  const section = useBotSection(botId);
  return (
    <AskFrame
      label={askLabel(ask, botName, t)}
      ask={ask.kind}
      question={ask.kind === "question"}
      face={
        <BotFace botId={botId} hue={hue} size={ask.kind === "question" ? 28 : 40} state="waiting" />
      }
      name={botName}
      meta={meta ?? section ?? ""}
      kind={needKind(askNeed(ask))}
      text={<h3>{askHeading(ask, botName, t)}</h3>}
      className="animate-rise"
    >
      <AskBody
        ask={ask}
        botName={botName}
        place={topic === undefined ? undefined : askPlace(ask, botId, topic)}
        onRespond={onRespond}
        onStopAsking={onStopAsking}
      />
    </AskFrame>
  );
}

/**
 * What an ask takes to answer it, without its frame: the approval's command and answers, the
 * question's fields, or the field for a value. The ask card draws it in its frame, and the
 * Waiting page under the open ask's plate.
 */
export function AskBody({
  ask,
  botName,
  place,
  onRespond,
  onStopAsking,
}: {
  ask: Ask;
  botName: string;
  /** Where an answer begun here is kept until it is sent. */
  place?: AnswerPlace | undefined;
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
    return (
      <QuestionsForm
        key={ask.id}
        questions={ask.questions}
        botName={botName}
        busy={busy}
        place={place}
        onSend={(values) =>
          answer(
            "send",
            {
              kind: "question",
              answers: Object.fromEntries(ask.questions.map((q, i) => [q.id, values[i] ?? ""])),
            },
            { kind: "question", answers: values },
          )
        }
        onSkip={() => answer("skip", { kind: "dismiss" }, { kind: "declined" })}
      />
    );
  return <ValueBody ask={ask} botName={botName} busy={busy} answer={answer} />;
}

/** The answers under an ask card's form: stacked under a finger, in a row at the end otherwise. */
export function Buttons({ children }: { children: ReactNode }) {
  return (
    <div className="mt-4 flex flex-col-reverse gap-2 min-[640px]:flex-row min-[640px]:items-center min-[640px]:justify-end">
      {children}
    </div>
  );
}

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
  const [reasoning, setReasoning] = useState(false);
  const [reason, setReason] = useState("");
  const preview = writtenOut(approvalPreview(ask) ?? "");
  const why = approvalReason(ask);
  const lines = preview.split("\n");
  const folded = lines.length > PREVIEW_LINES && !unfolded;
  const offers = new Set(ask.choices);
  const choose = (choice: "once" | "session" | "always" | "deny", why?: string) =>
    answer(
      choice,
      { kind: "approval", choice, ...(why ? { reason: why } : {}) },
      { kind: "approval", choice },
    );
  return (
    <>
      {preview ? (
        <div className="rounded-xl bg-sunken ring-[0.5px] ring-line">
          <pre className="overflow-x-auto px-3.5 py-2.5 font-mono text-footnote leading-[1.6] whitespace-pre-wrap break-all">
            {folded ? lines.slice(0, PREVIEW_LINES).join("\n") : preview}
          </pre>
          {lines.length > PREVIEW_LINES ? (
            <Button
              variant="accent"
              size="sm"
              onClick={() => setUnfolded((value) => !value)}
              className="mx-1.5 mb-1.5"
            >
              {unfolded ? t("asks.approval.showLess") : t("asks.approval.showMore")}
            </Button>
          ) : null}
        </div>
      ) : null}
      {why ? (
        <p className="mt-2 text-footnote text-ink-2">
          {t("asks.approval.reason", { reason: why })}
        </p>
      ) : null}
      {reasoning ? (
        <form
          className="mt-3 flex flex-col gap-2"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void choose("deny", reason.trim() || undefined);
          }}
        >
          <Field label={t("asks.approval.reasonLabel", { name: botName })}>
            {({ id }) => (
              <Textarea
                id={id}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder={t("asks.approval.reasonPlaceholder")}
                rows={2}
                maxLength={2000}
                className="min-h-20 resize-none"
              />
            )}
          </Field>
          <Buttons>
            <Button disabled={busy !== null} onClick={() => setReasoning(false)}>
              {t("asks.notNow")}
            </Button>
            <Button variant="primary" type="submit" busy={busy === "deny"} disabled={busy !== null}>
              {t("asks.approval.sendDeny")}
            </Button>
          </Buttons>
        </form>
      ) : (
        <Buttons>
          {offers.has("session") || onStopAsking ? (
            <Menu>
              <MenuTrigger
                aria-label={t("asks.approval.more")}
                title={t("asks.approval.more")}
                disabled={busy !== null}
                className={cn(
                  iconButtonVariants({ variant: "filled", size: "md" }),
                  "self-center min-[640px]:me-auto",
                )}
              >
                <Ellipsis aria-hidden />
              </MenuTrigger>
              <MenuContent align="start">
                {offers.has("session") ? (
                  <MenuItem onClick={() => void choose("session")}>
                    {t("asks.approval.session")}
                  </MenuItem>
                ) : null}
                <MenuItem onClick={() => setReasoning(true)}>
                  {t("asks.approval.denyWithReason")}
                </MenuItem>
                {onStopAsking ? (
                  <MenuItem onClick={onStopAsking}>{t("asks.stopAsking.action")}</MenuItem>
                ) : null}
              </MenuContent>
            </Menu>
          ) : null}
          <Button
            data-choice="deny"
            busy={busy === "deny"}
            disabled={busy !== null}
            onClick={() => void choose("deny")}
          >
            {t("asks.approval.deny")}
          </Button>
          {offers.has("always") ? (
            <Button
              data-choice="always"
              busy={busy === "always"}
              disabled={busy !== null}
              onClick={() => void choose("always")}
            >
              {t("asks.approval.always")}
            </Button>
          ) : null}
          {offers.has("once") ? (
            <Button
              variant="primary"
              data-choice="once"
              busy={busy === "once"}
              disabled={busy !== null}
              onClick={() => void choose("once")}
            >
              {t("asks.approval.once")}
            </Button>
          ) : null}
        </Buttons>
      )}
    </>
  );
}

const offers = (question: AskQuestion, answer: string) =>
  (question.multiple ? answer.split(", ") : [answer]).every((each) =>
    question.choices.includes(each),
  );

/**
 * One to a few questions with their choices and room for other words, sent together: a Bot's
 * question in its chat, and what a blocked task asks. What stands in it is kept at `place` until
 * `onSend` says it was taken.
 */
export function QuestionsForm({
  questions,
  botName,
  busy,
  place,
  onSend,
  onSkip,
}: {
  questions: AskQuestion[];
  botName: string;
  busy: string | null;
  place: AnswerPlace | undefined;
  onSend: (values: string[]) => Promise<boolean>;
  onSkip?: () => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const valuesOf = ({ words, files }: Written) =>
    Object.fromEntries(
      questions.map(({ id }) => [
        id,
        withFiles(
          (words[id] ?? "").trim(),
          (files[id] ?? []).map(({ path }) => path),
        ),
      ]),
    );
  const draft = useAnswerDraft(place, (written) => {
    const values = valuesOf(written);
    const said = questions.filter(({ id }) => values[id]);
    return questions.length > 1 ? answeredCard(said, values) : (values[said[0]?.id ?? ""] ?? "");
  });
  const given = useAnswerFiles(draft.written, draft.change);
  const answers = draft.written.words;
  // A kept answer that is none of the choices was written in the person's own words.
  const [other, setOther] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      questions
        .filter(
          (each) =>
            (answers[each.id] && !offers(each, answers[each.id] ?? "")) ||
            draft.written.files[each.id]?.length,
        )
        .map(({ id }) => [id, true]),
    ),
  );
  const setAnswer = (id: string, value: string) =>
    draft.change((written) => ({ ...written, words: { ...written.words, [id]: value } }));
  const ready = questionsReady(questions, valuesOf(draft.written)) && !given.uploading;
  const several = questions.length > 1;
  const send = (values: Record<string, string>) =>
    void draft.send(() => onSend(questions.map(({ id }) => values[id] ?? "")));
  const skip = onSkip && (() => void draft.send(onSkip));
  // A lone question with one answer to pick goes the moment a choice is tapped.
  const lone = questions.length === 1 ? questions[0] : undefined;
  const oneTap =
    lone !== undefined && !lone.multiple && lone.choices.length > 0 && !(other[lone.id] ?? false);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) send(valuesOf(draft.written));
      }}
    >
      <div className="flex flex-col gap-4">
        {questions.map((question, index) => (
          <QuestionField
            key={question.id}
            question={question}
            botName={botName}
            label={
              several
                ? `${t("asks.question.step", { current: index + 1, total: questions.length })} · ${question.text}`
                : null
            }
            value={answers[question.id] ?? ""}
            other={other[question.id] ?? question.choices.length === 0}
            disabled={busy !== null}
            files={given.of(question.id)}
            onOther={(value) => {
              setOther((all) => ({ ...all, [question.id]: value }));
              // Files go with a person's own words, so a choice picked instead leaves them out.
              if (value) setAnswer(question.id, "");
              else {
                const own = given.of(question.id);
                for (const file of [...own.coming, ...own.given]) own.remove(file);
              }
            }}
            onChange={(value) => {
              setAnswer(question.id, value);
              if (oneTap) send({ [question.id]: value });
            }}
          />
        ))}
      </div>
      {oneTap ? (
        skip ? (
          <div className="mt-2 flex items-center justify-end">
            <Button
              variant="quiet"
              size="sm"
              busy={busy === "skip"}
              disabled={busy !== null}
              onClick={skip}
            >
              {t("asks.question.skip")}
            </Button>
          </div>
        ) : null
      ) : (
        <Buttons>
          {skip ? (
            <Button busy={busy === "skip"} disabled={busy !== null} onClick={skip}>
              {t("asks.question.skip")}
            </Button>
          ) : null}
          <Button
            variant="primary"
            type="submit"
            busy={busy === "send"}
            disabled={!ready || busy !== null}
          >
            {t("asks.question.send")}
          </Button>
        </Buttons>
      )}
    </form>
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
  files,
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
  /** The files given with the person's own words; an answered card takes none. */
  files?: FieldFiles;
  onOther: (value: boolean) => void;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const fieldId = useId();
  const groupId = useId();
  const picked = new Set(
    question.multiple ? value.split(", ").filter(Boolean) : value ? [value] : [],
  );
  return (
    <fieldset className="flex flex-col gap-2">
      {label ? (
        <legend id={groupId} className="mb-2 text-subhead font-medium">
          {label}
        </legend>
      ) : (
        <legend className="sr-only">{question.text}</legend>
      )}
      {question.choices.length > 0 ? (
        <div role={question.multiple ? "group" : "radiogroup"} className="flex flex-col gap-2">
          {question.choices.map((choice, index) => {
            const on = !other && picked.has(choice);
            return (
              <button
                key={choice}
                type="button"
                role={question.multiple ? "checkbox" : "radio"}
                aria-checked={on}
                disabled={disabled}
                onClick={() => {
                  onOther(false);
                  onChange(
                    question.multiple ? toggleChoice(question, other ? "" : value, choice) : choice,
                  );
                }}
                className={cn(
                  "pressable flex min-h-13 items-center gap-2.5 rounded-2xl px-3.5 text-start text-body transition-colors duration-150",
                  on
                    ? "bg-elevated ring-[1.5px] ring-ink ring-inset"
                    : "bg-fill-2 enabled:hover:bg-fill-3",
                )}
              >
                <span className="min-w-0 flex-1 py-3 break-words">{choice}</span>
                {question.recommended === index ? (
                  <AskTag label={t("asks.question.suggests", { name: botName })} />
                ) : null}
                {on ? (
                  <span
                    aria-hidden
                    className="flex size-6 flex-none items-center justify-center rounded-full bg-accent text-accent-ink"
                  >
                    <Check className="size-3.5" />
                  </span>
                ) : (
                  <span
                    aria-hidden
                    className="size-6 flex-none rounded-full ring-[1.5px] ring-line ring-inset"
                  />
                )}
              </button>
            );
          })}
          {answered ? null : (
            <button
              type="button"
              aria-expanded={other}
              disabled={disabled}
              onClick={() => onOther(!other)}
              className="pressable inline-flex min-h-11 items-center gap-1.5 self-start px-1 text-footnote text-ink-2 hover:text-ink"
            >
              <PenLine aria-hidden className="size-4" />
              {t("asks.question.write")}
            </button>
          )}
        </div>
      ) : null}
      {other && files ? (
        <>
          <label htmlFor={fieldId} className="sr-only">
            {t("asks.question.typeAnswer")}
          </label>
          <AnswerWords
            id={fieldId}
            value={value}
            files={files}
            onValue={onChange}
            placeholder={t("asks.question.typeAnswer")}
            rows={2}
            className="min-h-20 resize-none"
          />
        </>
      ) : null}
    </fieldset>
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
  if (waitsForManager(ask))
    return (
      <>
        <p className="text-subhead text-pretty text-ink-2" data-note="for-manager">
          {t("asks.secret.waitsForManager", { name: botName })}
        </p>
        <Buttons>
          <Button
            busy={busy === "skip"}
            disabled={busy !== null}
            onClick={() => void answer("skip", { kind: "dismiss" }, { kind: "declined" })}
          >
            {t("asks.notNow")}
          </Button>
        </Buttons>
      </>
    );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready) return;
        const sent = valueAnswer(ask, value, identifier);
        setValue("");
        void answer("save", sent, { kind: "value" });
      }}
    >
      {ask.kind === "secret" && ask.prompt ? (
        <p className="mb-2 text-subhead text-ink-2">{ask.prompt}</p>
      ) : null}
      {ask.kind === "password" && ask.purpose === "sudo" && ask.detail ? (
        <pre className="mb-2 overflow-x-auto rounded-xl bg-sunken px-3.5 py-2 font-mono text-footnote whitespace-pre-wrap break-all">
          {writtenOut(ask.detail)}
        </pre>
      ) : null}
      {ask.kind === "code" ? (
        <p className="mb-2 text-subhead text-ink-2">{ask.hint ?? t("asks.code.hint")}</p>
      ) : null}
      <div className="flex flex-col gap-3">
        {login ? (
          <Field label={t("asks.login.identifier")}>
            {({ id }) => (
              <Input
                id={id}
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                autoComplete="username"
              />
            )}
          </Field>
        ) : null}
        <Field label={label} hint={note}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              type={ask.kind === "code" ? "text" : "password"}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              aria-describedby={describedBy}
              autoComplete={
                ask.kind === "code" ? "one-time-code" : login ? "current-password" : "off"
              }
              inputMode={ask.kind === "code" ? "numeric" : undefined}
              spellCheck={false}
              className={ask.kind === "code" ? "font-mono tracking-code" : undefined}
            />
          )}
        </Field>
      </div>
      <Buttons>
        <Button
          busy={busy === "skip"}
          disabled={busy !== null}
          onClick={() => void answer("skip", { kind: "dismiss" }, { kind: "declined" })}
        >
          {t("asks.notNow")}
        </Button>
        <Button
          variant="primary"
          type="submit"
          busy={busy === "save"}
          disabled={!ready || busy !== null}
        >
          {ask.kind === "code" ? t("asks.code.enter") : t("asks.secret.save")}
        </Button>
      </Buttons>
    </form>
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
  className,
}: {
  ask: Ask;
  receipt: Receipt;
  answer: string | undefined;
  botId: string;
  hue: number;
  botName: string;
  /** Where the Bot sits and when it asked; its roster section when not given. */
  meta?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const section = useBotSection(botId);
  const [back, setBack] = useState(false);
  const undo = receiptUndo(receipt);
  const takeBack = useTakeBack(() => setBack(true));
  const undoButton =
    !back && undo && answer ? (
      <Button
        size="sm"
        data-action="take-back"
        busy={takeBack.isPending}
        onClick={() => takeBack.mutate(answer)}
        className={ASK_BUTTON}
      >
        {t("asks.done.undo")}
      </Button>
    ) : null;
  // The drawn question card stays open on its answer, with what followed and Undo under it.
  if (ask.kind === "question" && receipt.kind === "question") {
    const rows = answeredQuestion(ask, receipt);
    const said = receipt.answers.filter(Boolean).map(readableAnswer).join(" · ");
    return (
      <div data-answered className={className}>
        <AskFrame
          question
          face={<BotFace botId={botId} hue={hue} size={28} state="done" />}
          name={botName}
          meta={meta ?? section ?? ""}
          kind="question"
          text={<h3>{questionTitle(ask.questions, t)}</h3>}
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
              onOther={() => {}}
              onChange={() => {}}
            />
          ) : null}
          <div className="mt-2.5 flex min-h-9 items-center gap-2.5">
            <span role="status" className="min-w-0 flex-1 text-footnote text-pretty text-ink-2">
              {back
                ? t("asks.done.askAgain", { name: botName })
                : rows
                  ? t("asks.done.sent")
                  : t("asks.done.sentWith", { answer: said })}
            </span>
            {undoButton}
          </div>
        </AskFrame>
      </div>
    );
  }
  const { title, line } = answeredWords({ ask, receipt, botName, back }, t);
  return (
    <AskDone
      botId={botId}
      hue={hue}
      title={title}
      line={line ? <span className="line-clamp-2">{line}</span> : null}
      className={className}
      action={undoButton}
    />
  );
}

/** One quiet line where an ask was, once it ended without an answer here. */
export function AskReceipt({ ask, receipt }: { ask: Ask; receipt: Receipt }) {
  const { t } = useTranslation();
  const { asked, text } = endedWords(ask, receipt, t);
  const icon = ((): ReactNode => {
    switch (receipt.kind) {
      case "approval":
        return receipt.choice === "deny" ? (
          <CircleSlash className="size-4" />
        ) : (
          <Check className="size-4 text-success" />
        );
      case "missed":
      case "expired":
        return <Clock className="size-4" />;
      case "instead":
        return <MessageSquareText className="size-4" />;
      case "declined":
        return <X className="size-4" />;
      case "question":
      case "value":
        return <Check className="size-4 text-success" />;
    }
  })();
  return (
    <p className="flex items-start gap-2 text-subhead text-ink-2">
      <span aria-hidden className="mt-0.5 shrink-0">
        {icon}
      </span>
      <span className="min-w-0 break-words">
        {asked ? <span className="text-ink-2">{asked} · </span> : null}
        {text}
      </span>
    </p>
  );
}
