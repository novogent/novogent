import { postponeChoices } from "@novogent/core";
import { reminderText, useRemind } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { AlarmClock, CalendarClock } from "lucide-react";
import { useState } from "react";

import type { DeferredPopupProps } from "@/components/deferred-popup";
import { PickMoment } from "@/components/for-you/later-menu";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuTrigger,
} from "@/components/shell/menu";

import type { MenuMessage, MessagePlace } from "./message-menu";

/** A message's menu, loaded on its first use: the times to be reminded of it. */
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
          <MenuGroup>
            <MenuLabel>{t("chat.remind.label")}</MenuLabel>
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
          </MenuGroup>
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
