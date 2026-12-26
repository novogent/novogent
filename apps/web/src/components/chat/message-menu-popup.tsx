import { postponeChoices } from "@novogent/core";
import {
  reminderText,
  ReplyNotesContext,
  useRemind,
  useSaveMessages,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import {
  AlarmClock,
  BookmarkPlus,
  CalendarClock,
  CornerLeftUp,
  ListChecks,
  ListEnd,
  ListTodo,
  RotateCw,
  Shuffle,
} from "lucide-react";
import { useContext, useLayoutEffect, useState } from "react";

import type { DeferredPopupProps } from "@/components/deferred-popup";
import { PickMoment } from "@/components/for-you/later-menu";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from "@/components/shell/menu";

import type { MenuMessage, MessagePlace } from "./message-menu";
import { TakeIdContext, TakingContext } from "./taking";

/**
 * A message's menu, loaded on its first use: the way to its question, keeping it, taking it to a
 * task or to another Bot, reminders.
 */
export function MessageMenuPopup({
  place,
  message,
  trigger,
  open,
  onOpenChange,
}: DeferredPopupProps & { place: MessagePlace; message: MenuMessage }) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const remind = useRemind();
  const { keep } = useSaveMessages();
  const { rowId, role } = message;
  const taking = useContext(TakingContext);
  const takeId = useContext(TakeIdContext);
  const [question, setQuestion] = useState<number | null>(null);
  // Set as the menu opens: choosing a message changes both, and the menu would change as it closes.
  const [offers, setOffers] = useState({ select: false, range: false });
  const notes = useContext(ReplyNotesContext);
  const again = role === "assistant" && notes?.again?.reply === takeId ? notes.again : null;
  useLayoutEffect(() => {
    if (open && rowId !== null && role === "assistant")
      setQuestion(place.questionOf?.(rowId) ?? null);
  }, [open, rowId, role, place]);
  useLayoutEffect(() => {
    if (open && taking && takeId !== null)
      setOffers({ select: !taking.picked.has(takeId), range: taking.to !== null });
  }, [open]);
  const remindAt = (at: number) =>
    remind.set({
      chat: place.chat,
      rowId: message.rowId,
      role: message.role,
      text: reminderText(message.text),
      remindAt: at,
    });
  return (
    <>
      <Menu open={open} onOpenChange={onOpenChange}>
        <MenuTrigger {...trigger} />
        <MenuContent align="end">
          {question === null ? null : (
            <MenuItem
              data-action="to-question"
              icon={<CornerLeftUp aria-hidden />}
              onClick={() => place.show?.(question)}
            >
              {t("chat.asked.toQuestion")}
            </MenuItem>
          )}
          {again?.menu ? (
            <MenuGroup>
              <MenuItem
                data-action="answer-again"
                icon={<RotateCw aria-hidden />}
                onClick={again.run}
              >
                {t("chat.memory.again")}
              </MenuItem>
              {again.menu.withModel ? (
                <MenuItem
                  data-action="answer-again-model"
                  icon={<Shuffle aria-hidden />}
                  onClick={again.menu.withModel}
                >
                  {t("chat.again.withModel")}
                </MenuItem>
              ) : null}
              <MenuLabel className="max-w-64 whitespace-normal">
                {t(again.menu.leaves ? "chat.again.leaves" : "chat.again.replaced")}
              </MenuLabel>
            </MenuGroup>
          ) : null}
          {role === "user" && message.text.trim() ? (
            <MenuItem
              data-action="save-message"
              icon={<BookmarkPlus aria-hidden />}
              onClick={() => keep(message.text)}
            >
              {t("chat.saved.save")}
            </MenuItem>
          ) : null}
          {taking?.task ? (
            <MenuItem
              data-action="take-one"
              icon={<ListTodo aria-hidden />}
              onClick={() => taking.task?.({ id: takeId, rowId, text: message.text })}
            >
              {t("chat.take.task")}
            </MenuItem>
          ) : null}
          {taking && takeId !== null && offers.select ? (
            <MenuItem
              data-action="take-select"
              icon={<ListChecks aria-hidden />}
              onClick={() => taking.toggle(takeId)}
            >
              {t("chat.take.select")}
            </MenuItem>
          ) : null}
          {taking && takeId !== null && offers.range ? (
            <MenuItem
              data-action="take-range"
              icon={<ListEnd aria-hidden />}
              onClick={() => taking.to?.(takeId)}
            >
              {t("chat.take.toHere")}
            </MenuItem>
          ) : null}
          <MenuSub>
            <MenuSubTrigger data-action="remind">{t("chat.remind.label")}</MenuSubTrigger>
            <MenuSubContent>
              {postponeChoices(Date.now()).map(({ choice, until }) => (
                <MenuItem
                  key={choice}
                  data-remind={choice}
                  icon={<AlarmClock aria-hidden />}
                  onClick={() => remindAt(choice === "hour" ? Date.now() + 3_600_000 : until)}
                >
                  {t(`chat.remind.at.${choice}`)}
                </MenuItem>
              ))}
              <MenuItem
                data-remind="pick"
                icon={<CalendarClock aria-hidden />}
                onClick={() => setPicking(true)}
              >
                {t("shell.forYou.later.pick")}
              </MenuItem>
            </MenuSubContent>
          </MenuSub>
        </MenuContent>
      </Menu>
      {picking ? (
        <PickMoment
          words={{
            title: t("chat.remind.pickTitle"),
            save: t("chat.remind.save"),
            hint: t("chat.remind.hint"),
          }}
          onClose={() => setPicking(false)}
          onPick={(at) => {
            setPicking(false);
            remindAt(at);
          }}
        />
      ) : null}
    </>
  );
}
