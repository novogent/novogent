import type { ColleagueAnswer, SentRequest } from "@novogent/api/schemas/colleagues";
import { personId } from "@novogent/api/schemas/person";
import { inOrder, mainRosterRow } from "@novogent/core";
import { usePeoplePictures, useSentRequest, useWhenBack } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { Check, ChevronDown, Copy, PenLine } from "lucide-react";
import { useId, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { Markdown } from "@/components/chat/markdown";
import { useCopy } from "@/components/chat/use-copy";
import { Section } from "@/components/page";
import { PersonMark } from "@/components/person-mark";
import { useShell } from "@/components/shell/shell-context";
import { Notice } from "@/components/states";
import { useSentFrom } from "@/lib/sent-from";

/** The person's own requests, the newest first; `open` stands open, else the newest does. */
export function SentRequests({
  requests,
  open,
}: {
  requests: readonly SentRequest[];
  open: string | undefined;
}) {
  const { t } = useTranslation();
  const pictures = usePeoplePictures(requests.length > 0);
  const shown = requests.some(({ id }) => id === open) ? open : requests[0]?.id;
  return (
    <Section title={t("colleagues.sent.label")}>
      <ul id="sent-requests" className="flex flex-col gap-3">
        {requests.map((request) => (
          <SentCard
            key={request.id}
            request={request}
            pictures={pictures}
            startsOpen={request.id === shown}
          />
        ))}
      </ul>
    </Section>
  );
}

function SentCard({
  request,
  pictures,
  startsOpen,
}: {
  request: SentRequest;
  pictures: ReadonlyMap<string, string>;
  startsOpen: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const when = useWhenBack();
  const [open, setOpen] = useState(startsOpen);
  const [writing, setWriting] = useState(false);
  const { copied, copy } = useCopy();
  const bodyId = useId();
  const { id, title, prompt, due, withdrawn, answers } = request;
  const { summary, tooLong, withdraw, writeUp, busy } = useSentRequest(request, {
    mark: useSentFrom(),
    open: ({ botId, topic }) =>
      void navigate({ to: "/bots/$botId", params: { botId }, search: { topic } }),
  });
  const answered = answers.filter(({ state }) => state === "answered").length;
  const time = t(due < Date.now() ? "colleagues.sent.over" : "colleagues.sent.due", {
    when: when(due),
  });
  return (
    <li data-sent-request={id} data-withdrawn={withdrawn || undefined} className="card">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        data-action="open-request"
        onClick={() => setOpen((was) => !was)}
        className="flex min-h-14 w-full items-center gap-3 rounded-[inherit] px-4 py-3 text-start select-none hover:bg-fill-1 focus-visible:-outline-offset-2"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-heading text-subhead font-medium text-pretty break-words compact:text-title">
            {title}
          </span>
          <span className="mt-0.5 block text-footnote text-pretty text-ink-2">
            {withdrawn
              ? t("colleagues.sent.withdrawn")
              : `${time} · ${t("colleagues.sent.progress", { answered, people: answers.length })}`}
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn("size-4 shrink-0 text-ink-3 transition-transform", open && "rotate-180")}
        />
      </button>
      <div id={bodyId} hidden={!open} className="px-4 pb-4">
        <div className="rounded-xl bg-fill-1 px-3.5 py-3">
          <p className="text-footnote font-medium text-ink-2">{t("colleagues.sent.request")}</p>
          <p className="mt-0.5 text-subhead text-pretty break-words whitespace-pre-wrap">
            {prompt}
          </p>
        </div>
        <ul aria-label={t("colleagues.summary.label")} className="mt-2">
          {inOrder(answers).map((answer) => (
            <Answer
              key={answer.person.id}
              answer={answer}
              picture={pictures.get(personId(answer.person.id)) ?? null}
            />
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          {withdrawn ? (
            <Button busy={busy} data-action="restore-request" onClick={() => withdraw(false)}>
              {t("colleagues.restore")}
            </Button>
          ) : (
            <Button
              variant="quietDanger"
              busy={busy}
              data-action="withdraw-request"
              onClick={() => withdraw(true)}
            >
              {t("colleagues.withdraw")}
            </Button>
          )}
          <Button
            data-action="copy-summary"
            icon={copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            onClick={() => void copy(summary)}
          >
            {t(copied ? "colleagues.summary.copied" : "colleagues.summary.copy")}
          </Button>
          {answered > 0 ? (
            <Button
              variant="primary"
              data-action="write-up"
              icon={<PenLine aria-hidden />}
              onClick={() => setWriting(true)}
            >
              {t("colleagues.writeUp.action")}
            </Button>
          ) : null}
        </div>
      </div>
      <Sheet open={writing} onOpenChange={setWriting} title={t("colleagues.writeUp.action")}>
        {tooLong ? (
          <Notice tone="warning">{t("colleagues.writeUp.tooLong")}</Notice>
        ) : (
          <WriteUp busy={busy} onPick={writeUp} />
        )}
      </Sheet>
    </li>
  );
}

function Answer({ answer, picture }: { answer: ColleagueAnswer; picture: string | null }) {
  const { t } = useTranslation();
  const { person, state, text } = answer;
  return (
    <li data-answer={person.id} data-state={state} className="py-3 not-first:separator-t">
      <div className="flex items-center gap-3">
        <PersonMark
          name={person.name}
          picture={picture}
          className="size-8 bg-fill-3 text-caption text-ink"
        />
        <p className="min-w-0 flex-1 truncate text-subhead font-medium">{person.name}</p>
        <p className="max-w-[55%] text-end text-footnote text-pretty text-ink-2">
          {t(`colleagues.state.${state}`)}
        </p>
      </div>
      {text ? (
        <div className="mt-2 min-w-0 ps-11 break-words">
          <Markdown text={text} at={answer.at} />
        </div>
      ) : null}
    </li>
  );
}

/** The Bot that puts the answers together, in a new topic of the person's own. */
function WriteUp({ busy, onPick }: { busy: boolean; onPick: (botId: string) => void }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const bots = roster.rows.filter((row) => row.can.message);
  const [picked, setPicked] = useState<string | null>(null);
  const bot = bots.find((row) => row.id === picked) ?? mainRosterRow(bots) ?? bots[0];
  if (!bot) return <Notice tone="warning">{t("lessons.noBot")}</Notice>;
  return (
    <form
      className="flex flex-col gap-4.5 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        onPick(bot.id);
      }}
    >
      <Field label={t("colleagues.writeUp.pick")}>
        {({ id }) => (
          <Select
            id={id}
            name="write-up-bot"
            value={bot.id}
            options={bots.map((row) => ({ value: row.id, label: row.bot.name }))}
            onValueChange={setPicked}
          />
        )}
      </Field>
      <div className="flex justify-end">
        <Button type="submit" variant="primary" busy={busy} data-action="start-write-up">
          {t("colleagues.accept.start")}
        </Button>
      </div>
    </form>
  );
}
