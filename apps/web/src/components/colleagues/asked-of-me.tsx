import {
  ANSWER_MAX,
  DECLINE_MAX,
  REQUEST_PROMPT_MAX,
  type ReceivedRequest,
} from "@novogent/api/schemas/colleagues";
import { mainRosterRow } from "@novogent/core";
import {
  useAcceptRequest,
  useAnswerRequest,
  useOwnAnswer,
  useWhenBack,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { Link } from "@tanstack/react-router";
import { HandHelping } from "lucide-react";
import { useState } from "react";

import { BotFace } from "@/components/bot-face";
import { Sheet } from "@/components/bot-page/sheet";
import { useShell } from "@/components/shell/shell-context";
import { Notice } from "@/components/states";
import { useSentFrom } from "@/lib/sent-from";

type Opened = "accept" | "answer" | "decline" | null;

/**
 * What colleagues ask of the person, one card each: what is wanted and by when, what their Bot
 * would do, and the three ways to settle it. Nothing goes to the colleague before Send.
 */
export function AskedOfMe({ requests }: { requests: readonly ReceivedRequest[] }) {
  const { t } = useTranslation();
  if (requests.length === 0) return null;
  return (
    <ul
      id="for-you-colleagues"
      aria-label={t("colleagues.mine.label")}
      className="flex flex-col gap-3"
    >
      {requests.map((request) => (
        <AskedCard key={request.id} request={request} />
      ))}
    </ul>
  );
}

function AskedCard({ request }: { request: ReceivedRequest }) {
  const { t } = useTranslation();
  const when = useWhenBack();
  const [opened, setOpened] = useState<Opened>(null);
  const { id, title, prompt, from, state, due } = request;
  const accepted = state === "accepted";
  const time = t(due < Date.now() ? "colleagues.mine.late" : "colleagues.mine.due", {
    when: when(due),
  });
  return (
    <li data-request={id} data-state={state} className="card flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-9 flex-none place-items-center rounded-full bg-highlight text-highlight-ink"
        >
          <HandHelping className="size-4.5" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-subhead font-medium text-pretty break-words compact:text-title">
            {title}
          </p>
          <p className="mt-0.5 text-footnote text-ink-2">
            {t("colleagues.mine.asks", { name: from.name })} · {time}
          </p>
        </div>
      </div>
      {accepted ? (
        <AtWork request={request} />
      ) : (
        <div className="rounded-xl bg-fill-1 px-3.5 py-3">
          <p className="text-footnote font-medium text-ink-2">{t("colleagues.mine.does")}</p>
          <p className="mt-0.5 text-subhead text-pretty break-words whitespace-pre-wrap">
            {prompt}
          </p>
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="quiet" data-action="decline-request" onClick={() => setOpened("decline")}>
          {t("colleagues.decline.action")}
        </Button>
        {accepted ? (
          <Button
            variant="primary"
            data-action="answer-request"
            onClick={() => setOpened("answer")}
          >
            {t("colleagues.answer.review")}
          </Button>
        ) : (
          <>
            <Button data-action="answer-request" onClick={() => setOpened("answer")}>
              {t("colleagues.answer.own")}
            </Button>
            <Button
              variant="primary"
              data-action="accept-request"
              onClick={() => setOpened("accept")}
            >
              {t("colleagues.accept.action")}
            </Button>
          </>
        )}
      </div>
      <AcceptSheet request={request} open={opened === "accept"} close={() => setOpened(null)} />
      <AnswerSheet request={request} open={opened === "answer"} close={() => setOpened(null)} />
      <DeclineSheet request={request} open={opened === "decline"} close={() => setOpened(null)} />
    </li>
  );
}

/** Which Bot works on it, with the way into that chat. */
function AtWork({ request }: { request: ReceivedRequest }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const { botId, topic, from } = request;
  const bot = roster.rows.find((row) => row.id === botId && row.can.message);
  if (!bot || !topic)
    return <p className="text-subhead text-pretty text-ink-2">{t("colleagues.mine.closed")}</p>;
  return (
    <div className="flex items-center gap-3 rounded-xl bg-fill-1 px-3.5 py-3">
      <BotFace botId={bot.id} hue={bot.bot.hue ?? hueForBot(bot.id)} size={32} />
      <p className="min-w-0 flex-1 text-subhead text-pretty">
        {t("colleagues.mine.working", { bot: bot.bot.name, name: from.name })}
      </p>
      <Link
        to="/bots/$botId"
        params={{ botId: bot.id }}
        search={{ topic }}
        data-action="open-request-chat"
        className={buttonVariants({ size: "sm" })}
      >
        {t("colleagues.answer.chat")}
      </Link>
    </div>
  );
}

interface SheetProps {
  request: ReceivedRequest;
  open: boolean;
  close: () => void;
}

function AcceptSheet({ request, open, close }: SheetProps) {
  const { t } = useTranslation();
  // Kept outside the sheet, so one closed on the way and opened again starts no second chat.
  const accept = useAcceptRequest(request, { mark: useSentFrom(), open: close });
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => (next ? undefined : close())}
      width="wide"
      title={t("colleagues.accept.title")}
      description={t("colleagues.accept.detail", { name: request.from.name })}
    >
      <AcceptForm request={request} accept={accept} />
    </Sheet>
  );
}

function AcceptForm({
  request,
  accept,
}: {
  request: ReceivedRequest;
  accept: ReturnType<typeof useAcceptRequest>;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const bots = roster.rows.filter((row) => row.can.message);
  const [picked, setPicked] = useState<string | null>(null);
  const [prompt, setPrompt] = useState(request.prompt);
  const bot = bots.find((row) => row.id === picked) ?? mainRosterRow(bots) ?? bots[0];
  if (!bot) return <Notice tone="warning">{t("colleagues.accept.noBot")}</Notice>;
  return (
    <form
      className="flex flex-col gap-4.5 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        accept.start({ botId: bot.id, prompt });
      }}
    >
      <Field label={t("colleagues.accept.bot")}>
        {({ id }) => (
          <Select
            id={id}
            name="request-bot"
            value={bot.id}
            disabled={accept.busy}
            options={bots.map((row) => ({ value: row.id, label: row.bot.name }))}
            onValueChange={setPicked}
          />
        )}
      </Field>
      <Field
        label={t("colleagues.accept.prompt")}
        hint={t("colleagues.accept.promptHint", { name: request.from.name })}
      >
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            name="request-prompt"
            aria-describedby={describedBy}
            dir="auto"
            required
            maxLength={REQUEST_PROMPT_MAX}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            className="max-h-60"
          />
        )}
      </Field>
      {accept.failure ? <Notice tone="danger">{accept.failure}</Notice> : null}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" busy={accept.busy} data-action="start-request">
          {t("colleagues.accept.start")}
        </Button>
      </div>
    </form>
  );
}

/** The person's answer, which starts with their Bot's last words; only Send gives it away. */
export function AnswerSheet({ request, open, close }: SheetProps) {
  const { t } = useTranslation();
  const { name } = request.from;
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => (next ? undefined : close())}
      width="wide"
      title={t("colleagues.answer.title", { name })}
      description={t("colleagues.answer.detail", { name })}
    >
      <AnswerForm request={request} close={close} />
    </Sheet>
  );
}

function AnswerForm({ request, close }: Omit<SheetProps, "open">) {
  const { t } = useTranslation();
  const answer = useOwnAnswer(request);
  const send = useAnswerRequest(request, close);
  const hint = answer.working
    ? t("colleagues.answer.working")
    : answer.fromBot
      ? t("colleagues.answer.fromBot")
      : undefined;
  return (
    <form
      className="flex flex-col gap-4.5 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (answer.text.trim()) send.share(answer.text);
      }}
    >
      <Field label={t("colleagues.answer.label")} hint={hint}>
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            name="request-answer"
            aria-describedby={describedBy}
            dir="auto"
            required
            maxLength={ANSWER_MAX}
            value={answer.text}
            onChange={(event) => answer.change(event.target.value)}
            className="max-h-90 min-h-40"
          />
        )}
      </Field>
      <div className="flex justify-end">
        <Button
          type="submit"
          variant="primary"
          busy={send.busy}
          disabled={!answer.text.trim()}
          data-action="send-answer"
        >
          {t("colleagues.answer.send", { name: request.from.name })}
        </Button>
      </div>
    </form>
  );
}

function DeclineSheet({ request, open, close }: SheetProps) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => (next ? undefined : close())}
      title={t("colleagues.decline.title")}
    >
      <DeclineForm request={request} close={close} />
    </Sheet>
  );
}

function DeclineForm({ request, close }: Omit<SheetProps, "open">) {
  const { t } = useTranslation();
  const [word, setWord] = useState("");
  const send = useAnswerRequest(request, close);
  return (
    <form
      className="flex flex-col gap-4.5 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        send.decline(word);
      }}
    >
      <Field
        label={t("colleagues.decline.word", { name: request.from.name })}
        hint={t("colleagues.decline.optional")}
      >
        {({ id, describedBy }) => (
          <Input
            id={id}
            name="decline-word"
            aria-describedby={describedBy}
            autoComplete="off"
            maxLength={DECLINE_MAX}
            value={word}
            onChange={(event) => setWord(event.target.value)}
          />
        )}
      </Field>
      <div className="flex justify-end">
        <Button type="submit" variant="primary" busy={send.busy} data-action="confirm-decline">
          {t("colleagues.decline.action")}
        </Button>
      </div>
    </form>
  );
}
