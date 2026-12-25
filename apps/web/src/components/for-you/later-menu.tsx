import { PUT_OFF_MAX_MS } from "@novogent/api/schemas/put-off";
import { dayKey, postponeChoices } from "@novogent/core";
import { instantOf, tomorrowMorning, useWhenBack, type Moment } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";

import { MomentFields } from "@/components/board/plan-fields";
import { Sheet } from "@/components/bot-page/sheet";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/shell/menu";

/**
 * Later: a menu of when something that waits comes back, for this person alone, with a day and time
 * of their own last. A choice past `closes`, when it is due or its Bot stops waiting, is left out;
 * when none is left, the button's place says why.
 */
export function LaterMenu({
  disabled,
  closes = null,
  onPick,
}: {
  disabled: boolean;
  closes?: number | null;
  onPick: (until: number) => void;
}) {
  const { t } = useTranslation();
  const when = useWhenBack();
  const [picking, setPicking] = useState(false);
  if (closes !== null && closes > Date.now() && postponeChoices(Date.now(), closes).length === 0)
    return (
      <p data-later="closes" className="text-footnote text-pretty text-ink-2">
        {t("shell.forYou.later.closes", { when: when(closes) })}
      </p>
    );
  return (
    <>
      <Menu>
        <MenuTrigger data-action="postpone" disabled={disabled} className={buttonVariants()}>
          {t("company.cards.putOff")}
          <ChevronDown aria-hidden className="text-ink-2" strokeWidth={2} />
        </MenuTrigger>
        <MenuContent align="end">
          {postponeChoices(Date.now(), closes).map((each) => (
            <MenuItem
              key={each.choice}
              data-choice={each.choice}
              onClick={() => onPick(each.choice === "hour" ? Date.now() + 3_600_000 : each.until)}
            >
              {t(`company.cards.postpone.${each.choice}`)}
            </MenuItem>
          ))}
          <MenuItem data-choice="pick" onClick={() => setPicking(true)}>
            {t("shell.forYou.later.pick")}
          </MenuItem>
        </MenuContent>
      </Menu>
      {picking ? (
        <PickMoment
          closes={closes}
          onClose={() => setPicking(false)}
          onPick={(until) => {
            setPicking(false);
            onPick(until);
          }}
        />
      ) : null}
    </>
  );
}

/** A day and time of the person's own, within a month; `words` in place of putting off's. */
export function PickMoment({
  closes = null,
  words,
  onClose,
  onPick,
}: {
  closes?: number | null;
  words?: { title: string; save: string; hint: string; tooLate?: string };
  onClose: () => void;
  onPick: (until: number) => void;
}) {
  const { t } = useTranslation();
  const when = useWhenBack();
  const formId = useId();
  const [value, setValue] = useState<Moment>(() => {
    const morning = tomorrowMorning();
    return closes === null || closes <= Date.now() || instantOf(morning) < closes
      ? morning
      : { day: dayKey(Date.now()), minutes: morning.minutes };
  });
  const [wrong, setWrong] = useState<string | null>(null);
  const pick = () => {
    const now = Date.now();
    const at = instantOf(value);
    if (at <= now || at - now > PUT_OFF_MAX_MS) setWrong(t("shell.forYou.later.range"));
    else if (closes !== null && closes > now && at >= closes)
      setWrong(words?.tooLate ?? t("shell.forYou.later.before", { when: when(closes) }));
    else onPick(at);
  };
  return (
    <Sheet
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={words?.title ?? t("shell.forYou.later.title")}
      footer={
        <Button variant="primary" size="lg" type="submit" form={formId} data-action="save-later">
          {words?.save ?? t("shell.forYou.later.save")}
        </Button>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          pick();
        }}
      >
        <MomentFields
          value={value}
          onChange={(next) => {
            setWrong(null);
            setValue(next);
          }}
        />
        <p
          role={wrong ? "alert" : undefined}
          className={cn("mt-2.5 ps-1 text-footnote", wrong ? "text-danger" : "text-ink-2")}
        >
          {wrong ?? words?.hint ?? t("shell.forYou.later.hint")}
        </p>
      </form>
    </Sheet>
  );
}
