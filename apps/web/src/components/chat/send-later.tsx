import { laterChoices } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { CalendarClock, Clock } from "lucide-react";

import { PickMoment } from "@/components/for-you/later-menu";
import { MenuGroup, MenuItem, MenuLabel } from "@/components/shell/menu";

/** The part of a message box's send menu that keeps the message for a time. */
export function SendLaterItems({
  disabled,
  onSend,
  onPick,
}: {
  disabled: boolean;
  onSend: (at: number) => void;
  /** Opens the choice of a time of one's own (`PickSendTime`). */
  onPick: () => void;
}) {
  const { t } = useTranslation();
  return (
    <MenuGroup>
      <MenuLabel>{t("chat.later.label")}</MenuLabel>
      {laterChoices(Date.now()).map(({ choice, at }) => (
        <MenuItem
          key={choice}
          data-send-later={choice}
          disabled={disabled}
          icon={<Clock aria-hidden />}
          onClick={() => onSend(at)}
        >
          {t(`chat.remind.at.${choice}`)}
        </MenuItem>
      ))}
      <MenuItem
        data-send-later="pick"
        disabled={disabled}
        icon={<CalendarClock aria-hidden />}
        onClick={onPick}
      >
        {t("shell.forYou.later.pick")}
      </MenuItem>
    </MenuGroup>
  );
}

/** A day and time for a message, within a month. */
export function PickSendTime({
  onClose,
  onPick,
}: {
  onClose: () => void;
  onPick: (at: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <PickMoment
      words={{
        title: t("chat.later.pickTitle"),
        save: t("chat.later.save"),
        hint: t("chat.later.hint"),
      }}
      onClose={onClose}
      onPick={(at) => {
        onClose();
        onPick(at);
      }}
    />
  );
}
