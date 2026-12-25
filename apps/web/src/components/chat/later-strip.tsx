import type { LaterMessage } from "@novogent/api/schemas/later";
import { readableLine } from "@novogent/core";
import { useLater, useLaterMessages, useLaterWhy, useRoutineWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, iconButtonVariants } from "@novogent/ui/components/button";
import { Field, Textarea } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import {
  AlertCircle,
  ArrowUp,
  CalendarClock,
  ChevronDown,
  Clock,
  Ellipsis,
  Pencil,
  Undo2,
  X,
} from "lucide-react";
import { useId, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/shell/menu";

import { PickSendTime } from "./send-later";

/** How a group's message is read and written: the names in it stand as handles on the server. */
export interface LaterWords {
  shown: (text: string) => string;
  /** Null when a name in it could mean two members. */
  sent: (text: string) => string | null;
}

const AS_IT_IS: LaterWords = { shown: (text) => text, sent: (text) => text };

/**
 * The person's messages for later over the message box of the chat they go to: what waits with its
 * time or for a stopped Bot, what could not go with the reason, and what went late. Nobody else
 * sees them.
 */
export function LaterStrip({
  chat,
  audience,
  words = AS_IT_IS,
}: {
  /** The conversation's name. */
  chat: string;
  /** The `revision` of the readers shown to the person. */
  audience?: string;
  words?: LaterWords;
}) {
  const { t } = useTranslation();
  const { moment } = useRoutineWords();
  const { waiting, held, late, unsent } = useLaterMessages(chat);
  const later = useLater(audience);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<LaterMessage | null>(null);
  const [moving, setMoving] = useState<LaterMessage | null>(null);
  const listId = useId();
  const [next] = waiting;
  if (!next && held.length + late.length + unsent.length === 0) return null;
  const folded = waiting.length > 1 && !open;
  const row = (message: LaterMessage) => (
    <LaterRow
      key={message.id}
      message={message}
      text={words.shown(message.text)}
      busy={later.busy === message.id}
      onEdit={() => setEditing(message)}
      onMove={() => setMoving(message)}
      onNow={() => later.sendNow(message.id)}
      onTakeBack={() => later.remove(message)}
    />
  );
  return (
    <section
      aria-label={t("chat.later.list")}
      data-later
      className="max-h-[40dvh] overflow-y-auto rounded-2xl bg-elevated py-1"
    >
      <ul>{unsent.map(row)}</ul>
      <ul>
        {late.map((message) => (
          <li
            key={message.id}
            data-later-message={message.id}
            data-state="late"
            className="flex min-h-11 items-center gap-3 py-1 ps-3.5 pe-1.5"
          >
            <Clock aria-hidden className="size-4.5 shrink-0 text-ink-2" />
            <span role="status" className="min-w-0 flex-1 text-footnote text-pretty">
              {t("chat.later.late", { when: moment(message.sendAt) })}
            </span>
            <IconButton
              size="sm"
              label={t("chat.later.close")}
              onClick={() => later.remove(message)}
            >
              <X aria-hidden />
            </IconButton>
          </li>
        ))}
      </ul>
      <ul>{held.map(row)}</ul>
      {next && waiting.length > 1 ? (
        <Button
          variant="accent"
          size="sm"
          className="ms-1.5"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((was) => !was)}
        >
          {t("chat.later.ahead", { count: waiting.length, when: moment(next.sendAt) })}
          <ChevronDown aria-hidden className={cn("transition-transform", open && "rotate-180")} />
        </Button>
      ) : null}
      <ul id={listId} hidden={folded}>
        {waiting.map(row)}
      </ul>
      {moving ? (
        <PickSendTime
          onClose={() => setMoving(null)}
          onPick={(sendAt) => later.change({ id: moving.id, sendAt })}
        />
      ) : null}
      {editing ? (
        <EditLater
          message={editing}
          text={words.shown(editing.text)}
          busy={later.changing}
          onClose={() => setEditing(null)}
          onSave={(written) => {
            const text = words.sent(written);
            if (text === null) return false;
            later.change({ id: editing.id, text }, { onSuccess: () => setEditing(null) });
            return true;
          }}
        />
      ) : null}
    </section>
  );
}

function LaterRow({
  message,
  text,
  busy,
  onEdit,
  onMove,
  onNow,
  onTakeBack,
}: {
  message: LaterMessage;
  text: string;
  busy: boolean;
  onEdit: () => void;
  onMove: () => void;
  onNow: () => void;
  onTakeBack: () => void;
}) {
  const { t } = useTranslation();
  const { moment } = useRoutineWords();
  const why = useLaterWhy();
  const { id, state, problem, sendAt, files } = message;
  const unsent = state === "unsent";
  const held = state === "held";
  const count = files.length ? t("chat.later.files", { count: files.length }) : "";
  const line = readableLine(text) || text || count;
  const about = unsent
    ? t("chat.later.notSent", { why: why(problem) })
    : state === "sending"
      ? t("chat.later.sending")
      : held
        ? t("chat.held.waits")
        : t("chat.later.goes", { when: moment(sendAt) });
  return (
    <li
      data-later-message={id}
      data-state={state}
      className="flex min-h-13 items-center gap-3 py-1 ps-3.5 pe-1.5"
    >
      {unsent ? (
        <AlertCircle aria-hidden className="size-4.5 shrink-0 text-danger" />
      ) : (
        <Clock aria-hidden className="size-4.5 shrink-0 text-ink-2" />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-subhead">{line}</span>
        <span
          role={unsent ? "alert" : undefined}
          className={cn("text-footnote text-pretty", unsent ? "text-danger" : "text-ink-2")}
        >
          {[about, text ? count : ""].filter(Boolean).join(" · ")}
        </span>
      </span>
      <Menu>
        <MenuTrigger
          data-action="later-menu"
          disabled={busy || state === "sending"}
          aria-label={t("chat.later.more", { text: line })}
          title={t("chat.later.more", { text: line })}
          className={iconButtonVariants({ size: "sm" })}
        >
          <Ellipsis aria-hidden />
        </MenuTrigger>
        <MenuContent side="top" align="end">
          <MenuItem data-action="later-edit" icon={<Pencil aria-hidden />} onClick={onEdit}>
            {t("chat.later.edit")}
          </MenuItem>
          {held ? null : (
            <>
              <MenuItem data-action="later-now" icon={<ArrowUp aria-hidden />} onClick={onNow}>
                {t("chat.sendNow")}
              </MenuItem>
              <MenuItem
                data-action="later-move"
                icon={<CalendarClock aria-hidden />}
                onClick={onMove}
              >
                {t("chat.later.move")}
              </MenuItem>
            </>
          )}
          <MenuItem data-action="later-take-back" icon={<Undo2 aria-hidden />} onClick={onTakeBack}>
            {t("chat.takeBack")}
          </MenuItem>
        </MenuContent>
      </Menu>
    </li>
  );
}

function EditLater({
  message,
  text,
  busy,
  onClose,
  onSave,
}: {
  message: LaterMessage;
  text: string;
  busy: boolean;
  onClose: () => void;
  /** False when a name in the words could mean two members. */
  onSave: (text: string) => boolean;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const [written, setWritten] = useState(text);
  const [unclear, setUnclear] = useState(false);
  const { files } = message;
  return (
    <Sheet
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t("chat.later.editTitle")}
      footer={
        <Button
          variant="primary"
          size="lg"
          type="submit"
          form={formId}
          data-action="save-later-edit"
          disabled={!written.trim() && files.length === 0}
          busy={busy}
        >
          {t("chat.later.editSave")}
        </Button>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          setUnclear(!onSave(written.trim()));
        }}
      >
        <Field label={t("chat.later.editLabel")} error={unclear ? t("groups.whichBot") : null}>
          {({ id, describedBy, invalid }) => (
            <Textarea
              id={id}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              value={written}
              onChange={(event) => {
                setUnclear(false);
                setWritten(event.target.value);
              }}
            />
          )}
        </Field>
        {files.length ? (
          <p className="mt-2.5 ps-1 text-footnote text-ink-2">
            {files.map(({ name }) => name).join(", ")}
          </p>
        ) : null}
      </form>
    </Sheet>
  );
}
