import { LESSON_NOTE_MAX } from "@novogent/api/schemas/lessons";
import { MAX_ATTACHMENTS, mainRosterRow } from "@novogent/core";
import { useTeach, type TeachingChat } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { Switch } from "@novogent/ui/components/switch";
import { useNavigate } from "@tanstack/react-router";
import { FileText, Paperclip, X } from "lucide-react";
import { useId, useRef, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { useShell } from "@/components/shell/shell-context";
import { Notice } from "@/components/states";
import { useSentFrom } from "@/lib/sent-from";

/**
 * Hands a Bot something to learn from. In a chat it goes into that chat; elsewhere into a new topic
 * of the Bot, which opens so the person can watch and stop it. Without `botId` the person picks the
 * Bot.
 */
export function TeachSheet({
  botId,
  chat,
  open,
  onOpenChange,
}: {
  botId?: string;
  chat?: TeachingChat;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const bots = roster.rows.filter((row) => row.can.message);
  const [picked, setPicked] = useState<string | null>(null);
  const wanted = botId ?? picked ?? mainRosterRow(bots)?.id;
  const bot = bots.find((row) => row.id === wanted) ?? (botId ? null : bots[0]) ?? null;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="wide"
      title={t("lessons.title")}
      description={bot ? t("lessons.intro", { name: bot.bot.name }) : undefined}
    >
      {bot ? (
        <>
          {botId ? null : (
            <div className="mb-4.5">
              <Field label={t("lessons.bot")}>
                {({ id }) => (
                  <Select
                    id={id}
                    name="lesson-bot"
                    value={bot.id}
                    options={bots.map((row) => ({ value: row.id, label: row.bot.name }))}
                    onValueChange={setPicked}
                    className="w-full"
                  />
                )}
              </Field>
            </div>
          )}
          <TeachForm botId={bot.id} chat={chat} onDone={() => onOpenChange(false)} />
        </>
      ) : (
        <Notice tone="warning">{t("lessons.noBot")}</Notice>
      )}
    </Sheet>
  );
}

function TeachForm({
  botId,
  chat,
  onDone,
}: {
  botId: string;
  chat: TeachingChat | undefined;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const filesId = useId();
  const keepNote = useId();
  const teach = useTeach({
    botId,
    chat,
    mark: useSentFrom(),
    open: (to, topic) => {
      onDone();
      if (!chat)
        void navigate({
          to: "/bots/$botId",
          params: { botId: to },
          search: topic ? { topic } : {},
        });
    },
  });
  return (
    <form
      id="teach-form"
      className="flex flex-col gap-4.5 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        teach.start();
      }}
    >
      {chat ? (
        <div className="flex min-h-11 items-center justify-between gap-3">
          <span aria-hidden className="text-subhead font-medium">
            {t("lessons.work")}
          </span>
          <Switch
            id="lesson-work"
            label={t("lessons.work")}
            checked={teach.work}
            onCheckedChange={teach.setWork}
          />
        </div>
      ) : null}
      <div role="group" aria-labelledby={filesId} className="space-y-2">
        <p id={filesId} className="text-subhead font-medium">
          {t("lessons.files.label")}
        </p>
        {teach.files.length > 0 ? (
          <ul className="overflow-hidden rounded-xl bg-fill-1">
            {teach.files.map(({ file, size }) => (
              <li
                key={`${file.name}-${file.size}-${file.lastModified}`}
                data-lesson-file={file.name}
                className="flex items-center gap-3 ps-3.5 pe-1 not-first:separator-t"
              >
                <FileText aria-hidden className="size-4.5 shrink-0 text-ink-2" />
                <span className="min-w-0 flex-1 truncate text-subhead">{file.name}</span>
                <span className="shrink-0 text-footnote text-ink-2">{size}</span>
                <IconButton
                  variant="quiet"
                  label={t("lessons.files.remove", { name: file.name })}
                  disabled={teach.busy}
                  onClick={() => teach.remove(file)}
                >
                  <X aria-hidden />
                </IconButton>
              </li>
            ))}
          </ul>
        ) : null}
        <Button
          icon={<Paperclip aria-hidden />}
          disabled={teach.busy}
          onClick={() => input.current?.click()}
          data-action="lesson-add-files"
        >
          {t("lessons.files.add")}
        </Button>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          data-lesson-files
          onChange={(event) => {
            const chosen = [...(event.target.files ?? [])];
            // Cleared, so choosing the same file again still adds it.
            event.target.value = "";
            teach.add(chosen);
          }}
        />
        <p className="text-footnote text-pretty text-ink-2">
          {t("lessons.files.hint", { count: MAX_ATTACHMENTS })}
        </p>
      </div>
      {teach.records ? (
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-subhead font-medium">{t("lessons.keepRecording")}</p>
            <p id={keepNote} className="text-footnote text-pretty text-ink-2">
              {t("lessons.keepRecordingNote")}
            </p>
          </div>
          <Switch
            id="lesson-keep-recording"
            label={t("lessons.keepRecording")}
            describedBy={keepNote}
            checked={teach.keepRecording}
            onCheckedChange={teach.setKeepRecording}
          />
        </div>
      ) : null}
      <Field label={t("lessons.link.label")}>
        {({ id }) => (
          <Input
            id={id}
            name="lesson-url"
            type="text"
            inputMode="url"
            dir="ltr"
            autoComplete="off"
            autoCapitalize="none"
            value={teach.url}
            placeholder={t("lessons.link.placeholder")}
            onChange={(event) => teach.setUrl(event.target.value)}
          />
        )}
      </Field>
      <Field label={t("lessons.text.label")}>
        {({ id }) => (
          <Textarea
            id={id}
            name="lesson-text"
            dir="auto"
            value={teach.text}
            placeholder={t("lessons.text.placeholder")}
            onChange={(event) => teach.setText(event.target.value)}
            className="max-h-60"
          />
        )}
      </Field>
      <Field label={t("lessons.note.label")} hint={t("lessons.note.optional")}>
        {({ id, describedBy }) => (
          <Input
            id={id}
            name="lesson-note"
            aria-describedby={describedBy}
            autoComplete="off"
            maxLength={LESSON_NOTE_MAX}
            value={teach.note}
            placeholder={t("lessons.note.placeholder")}
            onChange={(event) => teach.setNote(event.target.value)}
          />
        )}
      </Field>
      {teach.problem ? <Notice tone="danger">{teach.problem}</Notice> : null}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" busy={teach.busy} data-action="teach">
          {t("lessons.start")}
        </Button>
      </div>
    </form>
  );
}
