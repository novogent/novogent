import { writtenOut } from "@novogent/api/schemas/written-out";
import type { Ask, AskAnswer, AskQuestion } from "@novogent/api/schemas/chat";
import {
  approvalPreview,
  approvalTitle,
  askNeed,
  PREVIEW_LINES,
  questionsReady,
  receiptUndo,
  toggleChoice,
  type Receipt,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, iconButtonVariants } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CircleSlash, Clock, Ellipsis, MessageSquareText, PenLine, X } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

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
import { client, orpc } from "@/utils/orpc";

type Respond = (answer: AskAnswer, receipt: Receipt) => Promise<void>;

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
  onRespond: Respond;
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
      <AskBody ask={ask} botName={botName} onRespond={onRespond} onStopAsking={onStopAsking} />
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
  onRespond,
  onStopAsking,
}: {
  ask: Ask;
  botName: string;
  onRespond: Respond;
  onStopAsking?: () => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null);
  const answer = async (key: string, value: AskAnswer, receipt: Receipt) => {
    setBusy(key);
    try {
      await onRespond(value, receipt);
    } catch {
      toast.error(t("asks.failed", { name: botName }));
    } finally {
      setBusy(null);
    }
  };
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

/** What an ask is, in a sentence that names its Bot: the region's name and an approval's title. */
export function askLabel(
  ask: Ask,
  botName: string,
  t: ReturnType<typeof useTranslation>["t"],
): string {
  switch (ask.kind) {
    case "approval":
      return t(approvalTitle(ask), { name: botName, host: ask.host ?? "" });
    case "question":
      return t("asks.question.from", { name: botName });
    case "secret":
      return t("asks.secret.title", { name: botName });
    case "password":
      return ask.purpose === "sudo"
        ? t("asks.sudo.title", { name: botName })
        : t("asks.unlock.title", { name: botName, what: ask.detail ?? "" });
    case "code":
      return ask.site ? t("asks.code.title", { site: ask.site }) : t("asks.code.titlePlain");
    case "login":
      return t("asks.login.title", { site: ask.site });
  }
}

/** The heading an ask shows: a question's own words, otherwise what it is. */
export function askHeading(
  ask: Ask,
  botName: string,
  t: ReturnType<typeof useTranslation>["t"],
): string {
  return ask.kind === "question" ? questionTitle(ask.questions, t) : askLabel(ask, botName, t);
}

function questionTitle(questions: AskQuestion[], t: ReturnType<typeof useTranslation>["t"]) {
  return questions.length === 1 ? (questions[0]?.text ?? "") : t("asks.question.several");
}

type Answer = (key: string, value: AskAnswer, receipt: Receipt) => Promise<void>;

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
      {ask.description ? (
        <p className="mt-2 text-footnote text-ink-2">
          {t("asks.approval.reason", { reason: ask.description })}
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
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [other, setOther] = useState<Record<string, boolean>>({});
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
  // A lone question with one answer to pick goes the moment a choice is tapped.
  const lone = ask.questions.length === 1 ? ask.questions[0] : undefined;
  const oneTap =
    lone !== undefined && !lone.multiple && lone.choices.length > 0 && !(other[lone.id] ?? false);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) send(ask.questions.map((q) => (answers[q.id] ?? "").trim()));
      }}
    >
      <div className="flex flex-col gap-4">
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
      </div>
      {oneTap ? (
        <div className="mt-2 flex items-center justify-end">
          <Button
            variant="quiet"
            size="sm"
            busy={busy === "skip"}
            disabled={busy !== null}
            onClick={() => void answer("skip", { kind: "dismiss" }, { kind: "declined" })}
          >
            {t("asks.question.skip")}
          </Button>
        </div>
      ) : (
        <Buttons>
          <Button
            busy={busy === "skip"}
            disabled={busy !== null}
            onClick={() => void answer("skip", { kind: "dismiss" }, { kind: "declined" })}
          >
            {t("asks.question.skip")}
          </Button>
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
      {other ? (
        <>
          <label htmlFor={fieldId} className="sr-only">
            {t("asks.question.typeAnswer")}
          </label>
          <Textarea
            id={fieldId}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={t("asks.question.typeAnswer")}
            rows={2}
            maxLength={10_000}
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
  ask: Extract<Ask, { kind: "secret" | "password" | "code" | "login" }>;
  botName: string;
  busy: string | null;
  answer: Answer;
}) {
  const { t } = useTranslation();
  // Kept only in this card while it is open; the value goes to Hermes in the answer and nowhere else.
  const [value, setValue] = useState("");
  const [identifier, setIdentifier] = useState("");
  const login = ask.kind === "login";
  const note =
    ask.kind === "secret"
      ? t("asks.secret.note", { name: botName })
      : ask.kind === "password"
        ? ask.purpose === "sudo"
          ? t("asks.sudo.note")
          : t("asks.unlock.note")
        : ask.kind === "code"
          ? t("asks.code.note")
          : t("asks.login.note", { name: botName });
  const fieldLabel =
    ask.kind === "secret"
      ? t("asks.secret.field")
      : ask.kind === "code"
        ? t("asks.code.field")
        : ask.kind === "login"
          ? t("asks.login.password")
          : ask.kind === "password" && ask.purpose === "sudo"
            ? t("asks.sudo.field")
            : t("asks.unlock.field");
  const ready = value.trim().length > 0 && (!login || identifier.trim().length > 0);
  // A key or login the Bot keeps works for everyone who writes to it, so the server takes it from
  // an owner only.
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  if ((ask.kind === "secret" || login) && access.data?.superadmin === false)
    return (
      <>
        <p className="text-subhead text-pretty text-ink-2" data-note="for-owner">
          {t("asks.secret.waitsForOwner", { name: botName })}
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
        const sent = login
          ? JSON.stringify({ identifier: identifier.trim(), password: value })
          : value.trim();
        setValue("");
        void answer("save", { kind: "value", value: sent }, { kind: "value" });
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
        <Field label={fieldLabel} hint={note}>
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
    const lone = ask.questions.length === 1 ? ask.questions[0] : undefined;
    // The choices stay when the answer was one of them; words written instead are said in the line.
    const rows =
      lone && !lone.multiple && lone.choices.includes(receipt.answers[0] ?? "") ? lone : undefined;
    const said = receipt.answers.filter(Boolean).join(" · ");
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
  const asked =
    ask.kind === "question"
      ? questionTitle(ask.questions, t)
      : ask.kind === "approval"
        ? (approvalPreview(ask) ?? t(approvalTitle(ask), { name: botName, host: ask.host ?? "" }))
        : null;
  const title = back ? t("asks.done.back") : receiptWords(receipt, t);
  const line = back
    ? undo === "forget"
      ? t("asks.done.forgot", { name: botName })
      : t("asks.done.mayRun", { name: botName })
    : receipt.kind === "approval" && !undo
      ? t("asks.done.ran")
      : asked;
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

/** Takes back a kept answer (`bots.unanswer`) and refreshes today's answers; refusals are toasts. */
export function useTakeBack(onBack?: () => void) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => client.bots.unanswer({ id }),
    onSuccess: () => onBack?.(),
    onError: (error) =>
      toast.error(
        error instanceof ORPCError && error.code === "NOT_UNDOABLE"
          ? t("asks.done.gone")
          : t("asks.done.failed"),
      ),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: orpc.bots.answers.key() }),
  });
}

/** What an answer did, in the words its receipt line uses. */
function receiptWords(receipt: Receipt, t: ReturnType<typeof useTranslation>["t"]): string {
  switch (receipt.kind) {
    case "approval":
      return t(`asks.receipt.${receipt.choice}`);
    case "question":
      return t("asks.receipt.answered");
    default:
      return t(`asks.receipt.${receipt.kind}`);
  }
}

/** Whether an ask ended by the person's answer here, which the answered card closes it to. */
export const answeredHere = (receipt: Receipt) =>
  receipt.kind === "approval" ||
  receipt.kind === "question" ||
  receipt.kind === "value" ||
  receipt.kind === "declined";

/** One quiet line where an ask was, once it ended without an answer here. */
export function AskReceipt({ ask, receipt }: { ask: Ask; receipt: Receipt }) {
  const { t } = useTranslation();
  const [icon, text] = ((): [ReactNode, string] => {
    switch (receipt.kind) {
      case "approval":
        return [
          receipt.choice === "deny" ? (
            <CircleSlash className="size-4" />
          ) : (
            <Check className="size-4 text-success" />
          ),
          t(`asks.receipt.${receipt.choice}`),
        ];
      case "question":
        return [
          <Check className="size-4 text-success" />,
          receipt.answers.filter(Boolean).join(" · ") || t("asks.receipt.answered"),
        ];
      case "missed":
        return [<Clock className="size-4" />, t("asks.receipt.missed")];
      case "expired":
        return [<Clock className="size-4" />, t("asks.receipt.expired")];
      case "instead":
        return [<MessageSquareText className="size-4" />, t("asks.receipt.instead")];
      case "declined":
        return [<X className="size-4" />, t("asks.receipt.declined")];
      case "value":
        return [<Check className="size-4 text-success" />, t("asks.receipt.value")];
    }
  })();
  const what =
    ask.kind === "question" && ask.questions.length === 1 ? ask.questions[0]?.text : undefined;
  return (
    <p className="flex items-start gap-2 text-subhead text-ink-2">
      <span aria-hidden className="mt-0.5 shrink-0">
        {icon}
      </span>
      <span className="min-w-0 break-words">
        {what ? <span className="text-ink-2">{what} · </span> : null}
        {text}
      </span>
    </p>
  );
}
