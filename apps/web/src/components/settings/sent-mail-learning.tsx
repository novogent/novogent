import { START_APPS } from "@novogent/api/schemas/routine-starts";
import {
  LEARNED_QUESTION_MAX,
  LEARNED_TEXT_MAX,
  STYLE_LINE_MAX,
  type Learned,
} from "@novogent/api/schemas/writing-style";
import { useMailboxChoice, type useWritingPage } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";
import { useMainBot } from "@/lib/use-main-bot";

import { ListGroup } from "./list";

type Page = ReturnType<typeof useWritingPage>;

/** Learning from mail the person sent: the choice, the reading, what it brought and forgetting it. */
export function SentMailLearning({ page }: { page: Page }) {
  const { t } = useTranslation();
  const [again, setAgain] = useState(false);
  const { learning, limits } = page;
  const state = learning?.state ?? "none";
  const reading = state === "reading";
  const read = state === "read";
  return (
    <div className="space-y-6" data-learning={state}>
      {/* Always in the page, so that a screen reader hears the reading begin and end. */}
      <div role="status" className="space-y-3 empty:hidden">
        {reading ? <Notice>{t("readyJobs.style.reading", { count: limits.count })}</Notice> : null}
        {page.trouble ? <Notice tone="warning">{page.trouble}</Notice> : null}
        {read && learning ? (
          <Notice>
            {t("readyJobs.style.read", {
              count: learning.conversations,
              mailbox: learning.mailbox ?? "",
            })}
          </Notice>
        ) : null}
      </div>

      {read && page.groups.length === 0 ? (
        <p className="px-1 text-subhead text-pretty text-ink-2">{t("readyJobs.style.nothing")}</p>
      ) : null}
      <Review page={page} />

      {read ? (
        <div className="space-y-3">
          {learning?.more ? null : (
            <p className="px-1 text-footnote text-pretty text-ink-2">
              {t("readyJobs.style.allRead", { most: limits.most })}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {learning?.more ? (
              <Button
                variant="primary"
                data-action="learn-more"
                busy={page.learnMore.isPending}
                onClick={() => page.learnMore.mutate()}
              >
                {t("readyJobs.style.more")}
              </Button>
            ) : null}
            {again || (learning?.conversations ?? 0) >= limits.most ? null : (
              <Button onClick={() => setAgain(true)}>{t("readyJobs.style.learn.other")}</Button>
            )}
          </div>
        </div>
      ) : null}

      {reading || (read && !again) ? null : (
        <LearnForm page={page} onStarted={() => setAgain(false)} />
      )}
      {page.begun ? <Forget page={page} /> : null}
    </div>
  );
}

/** What is read, by whom and which conversations, before the press that is the person's yes. */
function LearnForm({ page, onStarted }: { page: Page; onStarted: () => void }) {
  const { t } = useTranslation();
  const nameOf = useBotNames();
  const choice = useMailboxChoice();
  const { mailbox, labels } = choice;
  const { count } = page.limits;

  const body = () => {
    if (choice.pending) return <ListSkeleton label={t("common.loading")} rows={2} />;
    if (choice.failed)
      return (
        <LoadError message={t("readyJobs.style.learn.mailboxesFailed")} onRetry={choice.retry} />
      );
    if (!mailbox) return <NoMailbox choice={choice} />;
    return (
      <form
        className="card space-y-5 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (choice.wish)
            page.learn.mutate(choice.wish, {
              onSuccess: ({ refused }) => {
                if (!refused) onStarted();
              },
            });
        }}
      >
        {choice.own.length > 1 ? (
          <Field label={t("readyJobs.style.learn.mailbox")}>
            {({ id }) => (
              <Select
                id={id}
                value={mailbox.key}
                options={choice.own.map(({ key, label, botId }) => ({
                  value: key,
                  label,
                  detail: nameOf(botId),
                }))}
                onValueChange={choice.pickMailbox}
              />
            )}
          </Field>
        ) : (
          <p className="text-subhead font-medium break-words">{mailbox.label}</p>
        )}
        <Segmented
          legend={t("readyJobs.style.learn.by")}
          value={choice.by}
          options={[
            {
              value: "label",
              label: t("readyJobs.style.learn.byLabel"),
              name: t("readyJobs.style.learn.byLabel"),
            },
            {
              value: "search",
              label: t("readyJobs.style.learn.bySearch"),
              name: t("readyJobs.style.learn.bySearch"),
            },
          ]}
          onChange={choice.setBy}
        />
        {choice.by === "search" ? (
          <Field
            label={t("readyJobs.style.learn.search")}
            hint={t("readyJobs.style.learn.searchHint")}
          >
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                name="mail-search"
                maxLength={200}
                autoComplete="off"
                value={choice.words}
                onChange={(event) => choice.setWords(event.target.value)}
              />
            )}
          </Field>
        ) : labels.pending ? (
          <ListSkeleton label={t("common.loading")} rows={1} />
        ) : labels.failed ? (
          <Notice
            tone="warning"
            action={
              <Button size="sm" onClick={labels.retry}>
                {t("common.retry")}
              </Button>
            }
          >
            {t("readyJobs.style.learn.labelsFailed")}
          </Notice>
        ) : labels.listed.length === 0 ? (
          <p className="text-subhead text-ink-2">{t("readyJobs.style.learn.noLabels")}</p>
        ) : (
          <Field label={t("readyJobs.style.learn.label")}>
            {({ id }) => (
              <Select
                id={id}
                value={labels.value}
                placeholder={t("readyJobs.style.learn.pickLabel")}
                options={labels.listed.map(({ id: value, name }) => ({ value, label: name }))}
                onValueChange={labels.pick}
              />
            )}
          </Field>
        )}
        <p className="text-footnote text-pretty text-ink-2">
          {t("readyJobs.style.learn.privacy", { bot: nameOf(mailbox.botId) })}
        </p>
        <Button
          type="submit"
          variant="primary"
          data-action="learn-start"
          busy={page.learn.isPending}
          disabled={!choice.wish}
        >
          {t("readyJobs.style.learn.start", { count })}
        </Button>
      </form>
    );
  };

  return (
    <section className="space-y-3">
      <div className="space-y-1 px-1">
        <h2 className="font-heading text-title">{t("readyJobs.style.learn.title")}</h2>
        <p className="text-subhead text-pretty text-ink-2">
          {t("readyJobs.style.learn.text", { count })}
        </p>
      </div>
      {body()}
      {choice.unread ? (
        <p className="px-1 text-footnote text-pretty text-ink-2">
          {t("readyJobs.style.learn.unread")}
        </p>
      ) : null}
    </section>
  );
}

/** Why no mailbox can be read yet, and where that is put right. */
function NoMailbox({ choice }: { choice: ReturnType<typeof useMailboxChoice> }) {
  const { t } = useTranslation();
  const main = useMainBot();
  const { other, connects } = choice;
  const botId = other?.botId ?? main?.id;
  const words =
    other?.stands === "notOwn" && !connects
      ? t("readyJobs.style.none.notOwnAsk")
      : other && other.stands !== "own"
        ? t(`readyJobs.style.none.${other.stands}`, { mailbox: other.label })
        : t(connects ? "readyJobs.style.none.connect" : "readyJobs.style.none.ask");
  return (
    <div className="card space-y-3 p-4" data-no-mailbox={other?.stands ?? "none"}>
      <p className="text-subhead text-pretty break-words">{words}</p>
      {connects && botId ? (
        <Link
          to="/bots/$botId/connections"
          params={{ botId }}
          search={{ app: START_APPS.mail }}
          className={buttonVariants()}
        >
          {t("readyJobs.style.none.open")}
        </Link>
      ) : null}
    </div>
  );
}

/** Everything learned, each to keep, change or delete. A rule waits for a press of its own. */
function Review({ page }: { page: Page }) {
  const { t } = useTranslation();
  if (page.groups.length === 0) return null;
  return (
    <div className="space-y-6">
      {page.groups.map(({ kind, items }) => (
        <ListGroup
          key={kind}
          title={t(`readyJobs.style.kinds.${kind}`)}
          aside={<span className="tabular-nums">{items.length}</span>}
          footer={kind === "rule" ? t("readyJobs.style.ruleNote") : undefined}
        >
          {items.map((item) => (
            <LearnedItem key={item.id} item={item} page={page} />
          ))}
        </ListGroup>
      ))}
      {page.waiting.length > 1 ? (
        <Button
          data-action="keep-all"
          busy={page.keepAll.isPending}
          onClick={() => page.keepAll.mutate(page.waiting)}
        >
          {t("readyJobs.style.keepAll")}
        </Button>
      ) : null}
    </div>
  );
}

function LearnedItem({ item, page }: { item: Learned; page: Page }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { id, kind, question, text, times, kept } = item;
  const name = question ?? text;
  return (
    <li
      className="space-y-2 px-4 py-3 not-first:separator-t"
      data-learned={kind}
      data-kept={kept || undefined}
    >
      {open ? (
        <ChangeItem item={item} page={page} close={() => setOpen(false)} />
      ) : (
        <>
          {question ? <p className="text-body font-medium break-words">{question}</p> : null}
          <p className="text-subhead text-pretty break-words whitespace-pre-line">{text}</p>
          <p className="text-footnote text-ink-2">
            {[
              kept ? t("readyJobs.style.kept") : null,
              times > 0 ? t("readyJobs.style.seen", { count: times }) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="flex flex-wrap gap-2">
            {kept ? null : (
              <Button
                size="sm"
                aria-label={t("readyJobs.style.keepThis", { text: name })}
                busy={page.keep.isPending && page.keep.variables.id === id}
                onClick={() => page.keep.mutate({ id })}
              >
                {t("readyJobs.style.keep")}
              </Button>
            )}
            <Button
              size="sm"
              aria-label={t("readyJobs.style.changeThis", { text: name })}
              onClick={() => setOpen(true)}
            >
              {t("readyJobs.style.change")}
            </Button>
            <Button
              size="sm"
              variant="quietDanger"
              aria-label={t("readyJobs.style.dropThis", { text: name })}
              busy={page.drop.isPending && page.drop.variables === id}
              onClick={() => page.drop.mutate(id)}
            >
              {t("readyJobs.style.drop")}
            </Button>
          </div>
        </>
      )}
    </li>
  );
}

/** One learned thing in the person's words; saving it keeps it. */
function ChangeItem({ item, page, close }: { item: Learned; page: Page; close: () => void }) {
  const { t } = useTranslation();
  const [question, setQuestion] = useState(item.question ?? "");
  const [text, setText] = useState(item.text);
  const answers = item.kind === "answer";
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        page.keep.mutate(
          { id: item.id, text, ...(answers ? { question } : {}) },
          { onSuccess: close },
        );
      }}
    >
      {answers ? (
        <Field label={t("readyJobs.style.question")}>
          {({ id }) => (
            <Input
              id={id}
              maxLength={LEARNED_QUESTION_MAX}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
            />
          )}
        </Field>
      ) : null}
      <Field label={t(answers ? "readyJobs.style.answer" : "readyJobs.style.text")}>
        {({ id }) => (
          <Textarea
            id={id}
            rows={answers ? 5 : 2}
            maxLength={item.kind === "tone" ? STYLE_LINE_MAX : LEARNED_TEXT_MAX}
            value={text}
            onChange={(event) => setText(event.target.value)}
            autoFocus
          />
        )}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant="primary"
          busy={page.keep.isPending}
          disabled={!text.trim() || (answers && !question.trim())}
        >
          {t("readyJobs.style.keep")}
        </Button>
        <Button onClick={close}>{t("readyJobs.style.cancel")}</Button>
      </div>
    </form>
  );
}

/** Deletes everything that came from the mail; it asks once, because nothing brings it back. */
function Forget({ page }: { page: Page }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <Button variant="quietDanger" data-action="forget-learned" onClick={() => setOpen(true)}>
        {t("readyJobs.style.forget")}
      </Button>
    );
  return (
    <div className="card space-y-3 p-4" role="group" aria-label={t("readyJobs.style.forget")}>
      <p className="text-subhead text-pretty">{t("readyJobs.style.forgetNote")}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="danger" busy={page.forget.isPending} onClick={() => page.forget.mutate()}>
          {t("readyJobs.style.forgetConfirm")}
        </Button>
        <Button onClick={() => setOpen(false)} autoFocus>
          {t("readyJobs.style.cancel")}
        </Button>
      </div>
    </div>
  );
}
