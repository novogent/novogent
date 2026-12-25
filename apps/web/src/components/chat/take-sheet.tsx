import { MAX_ATTACHMENTS, readableLine, type TakenFile, type TakenMessage } from "@novogent/core";
import { useTakeMessages } from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Field, Textarea } from "@novogent/ui/components/field";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { AlertCircle, X } from "lucide-react";
import { useId } from "react";

import { BotFace } from "@/components/bot-face";
import { Sheet } from "@/components/bot-page/sheet";
import { useShell } from "@/components/shell/shell-context";
import { Notice } from "@/components/states";

const LABEL = "pb-2 text-subhead font-medium";
const NOTE_MAX = 4000;

/**
 * Sends a copy of chosen messages to other Bots: every message that goes, whose words are copied,
 * the files, who gets it and a note. Once sent, the way to each new topic.
 */
export function TakeSheet({
  messages,
  except,
  from,
  address,
  read,
  onClose,
}: {
  messages: readonly TakenMessage[];
  /** The Bot of the chat they come from, which has them already. */
  except: string | null;
  /** The line that says where the copy comes from, and the address after it. */
  from: string;
  address: string;
  read: (file: TakenFile) => Promise<File>;
  onClose: (done: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const whatId = useId();
  const whoId = useId();
  const { roster } = useShell();
  const rows = roster.rows.filter((row) => row.can.message && row.id !== except);
  const take = useTakeMessages({ messages, from, address, read });
  const others = [...new Set(messages.filter(({ other }) => other).map(({ who }) => who))];
  const left = messages.length - take.fits;
  const reached = rows.filter((row) => take.sent.has(row.id));
  return (
    <Sheet
      open
      onOpenChange={() => onClose(take.done)}
      title={t("chat.take.title")}
      width="wide"
      footer={
        take.done ? (
          <Button variant="primary" size="lg" data-action="take-done" onClick={() => onClose(true)}>
            {t("chat.take.done")}
          </Button>
        ) : (
          <Button
            variant="primary"
            size="lg"
            data-action="take-submit"
            disabled={take.picked.size === 0 || take.fits === 0}
            busy={take.busy}
            onClick={take.send}
          >
            {t(take.busy ? "chat.take.sending" : "chat.take.submit")}
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-4.5 pt-1">
        {reached.length > 0 ? (
          <ul role="status" className="rounded-xl bg-fill-1 py-1">
            {reached.map((row) => {
              const to = take.sent.get(row.id);
              return (
                <li
                  key={row.id}
                  data-taken-to={row.id}
                  data-state={to?.state}
                  className="flex min-h-12 items-center gap-3 px-3.5"
                >
                  {to?.state === "sending" ? (
                    <Spinner className="size-5" />
                  ) : to?.state === "failed" ? (
                    <AlertCircle aria-hidden className="size-5 text-danger" />
                  ) : (
                    <BotFace botId={row.id} hue={hueForBot(row.bot)} size={28} state="done" />
                  )}
                  <span className="min-w-0 flex-1 text-subhead">
                    {to?.state === "sending"
                      ? t("chat.take.sending")
                      : t(to?.state === "failed" ? "chat.take.failed" : "chat.take.sent", {
                          name: row.bot.name,
                        })}
                  </span>
                  {to?.state === "done" ? (
                    <Link
                      to="/bots/$botId"
                      params={{ botId: row.id }}
                      search={{ topic: to.topic }}
                      onClick={() => onClose(true)}
                      className={buttonVariants({ size: "sm" })}
                    >
                      {t("chat.take.open")}
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
        {take.done ? null : (
          <>
            <section aria-labelledby={whatId}>
              <h3 id={whatId} className={LABEL}>
                {t("chat.take.what")}
              </h3>
              <ul className="max-h-56 overflow-y-auto rounded-xl bg-fill-1 py-1.5">
                {messages.map((message, index) => (
                  <li
                    key={message.id}
                    data-taken={message.id}
                    className={cn(
                      "flex items-baseline gap-2 px-3.5 py-1.5 text-footnote",
                      index >= take.fits && "text-ink-3",
                    )}
                  >
                    <span className="max-w-32 flex-none truncate font-medium">{message.who}</span>
                    <span className="min-w-0 flex-1 truncate">
                      {readableLine(message.text) ||
                        joinList(
                          message.files.map(({ name }) => name),
                          i18n.language,
                        )}
                    </span>
                    {index >= take.fits ? (
                      <span className="flex-none">{t("chat.take.staysBehind")}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
              {others.length > 0 ? (
                <p className="pt-2 text-footnote text-ink-2">
                  {t("chat.take.others", { names: joinList(others, i18n.language) })}
                </p>
              ) : null}
            </section>
            {left > 0 ? (
              <Notice tone="warning">{t("chat.take.noFit", { count: left })}</Notice>
            ) : null}
            {take.files.length > 0 ? (
              <section aria-label={t("chat.take.files")}>
                <ul className="flex flex-wrap gap-2">
                  {take.files.map((file) => (
                    <li
                      key={file.key}
                      data-taken-file={file.name}
                      className="flex max-w-full items-center rounded-full bg-fill-1 ps-3.5"
                    >
                      <span className="min-w-0 truncate text-footnote">{file.name}</span>
                      <button
                        type="button"
                        disabled={take.busy}
                        aria-label={t("chat.take.leaveOut", { name: file.name })}
                        onClick={() => take.leaveOut(file.key)}
                        className="grid size-11 flex-none place-items-center rounded-full text-ink-2 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
                      >
                        <X aria-hidden className="size-3.5" strokeWidth={2} />
                      </button>
                    </li>
                  ))}
                </ul>
                {take.filesLeft > 0 ? (
                  <p className="pt-2 text-footnote text-ink-2">
                    {t("chat.take.filesLeft", { count: take.filesLeft, max: MAX_ATTACHMENTS })}
                  </p>
                ) : null}
              </section>
            ) : null}
            {take.problem ? (
              <Notice role="alert" tone="warning">
                {take.problem}
              </Notice>
            ) : null}
            {rows.length === 0 ? (
              <Notice tone="warning">{t("chat.take.noBot")}</Notice>
            ) : (
              <div role="group" aria-labelledby={whoId}>
                <p id={whoId} className={LABEL}>
                  {t("chat.take.who")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {rows.map((row) => (
                    <label
                      key={row.id}
                      data-take-who={row.id}
                      className="relative pressable inline-flex h-11 max-w-full cursor-pointer items-center gap-2 rounded-full bg-fill-1 ps-1.5 pe-3.5 text-subhead font-medium text-ink select-none hover:not-has-checked:bg-fill-2 has-checked:bg-accent has-checked:text-accent-ink has-disabled:cursor-default has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-ring"
                    >
                      <input
                        type="checkbox"
                        checked={take.picked.has(row.id)}
                        // One that has it already gets no second copy.
                        disabled={take.busy || take.sent.get(row.id)?.state === "done"}
                        onChange={() => take.pick(row.id)}
                        className="sr-only"
                      />
                      <BotFace botId={row.id} hue={hueForBot(row.bot)} size={32} state={row.face} />
                      <span className="truncate">{row.bot.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <Field label={t("chat.take.note")}>
              {({ id, describedBy }) => (
                <Textarea
                  id={id}
                  value={take.note}
                  rows={2}
                  maxLength={NOTE_MAX}
                  aria-describedby={describedBy}
                  placeholder={t("chat.take.noteHint")}
                  onChange={(event) => take.setNote(event.target.value)}
                />
              )}
            </Field>
            <p className="text-footnote text-pretty text-ink-2">{t("chat.take.onlyYou")}</p>
          </>
        )}
      </div>
    </Sheet>
  );
}
