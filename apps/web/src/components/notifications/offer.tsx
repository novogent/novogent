import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { useId, useState } from "react";

import { BotFace } from "@/components/bot-face";

import { deviceState, noteLanguageOf, turnOn, type DeviceState } from "./device";

export interface OfferBot {
  id: string;
  isDefault: boolean;
  hue: number | null;
}

/**
 * "Get notified when a Bot finishes?", asked in the app's own words before the browser asks in
 * its own: a small card under the pane's bar, whose buttons stay free, once, right after a reply lands. Allow asks the
 * browser and signs up; Not now remembers the answer on this browser.
 */
export function NotificationOffer({
  bot,
  onDone,
  onLater,
}: {
  bot: OfferBot;
  onDone: (result: { on: boolean; state: DeviceState }) => void;
  onLater: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [asking, setAsking] = useState(false);
  const label = useId();
  const hue = hueForBot(bot);

  const allow = async () => {
    setAsking(true);
    const on = await turnOn(
      noteLanguageOf(i18n.language),
      t("notifications.settings.unknownDevice"),
    );
    setAsking(false);
    onDone({ on, state: deviceState() });
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(var(--ng-inset-top)+var(--ng-bar-h)+20px)] z-50 flex justify-center px-4 min-[900px]:start-75">
      <section
        role="dialog"
        aria-modal="false"
        aria-labelledby={label}
        className="glass pointer-events-auto flex w-full max-w-100 animate-pop flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl py-2.5 pe-2.5 ps-3 shadow-float"
      >
        <BotFace botId={bot.id} hue={hue} size={30} state="done" />
        <p id={label} className="min-w-0 flex-[1_1_7rem] text-subhead font-medium text-balance">
          {t("notifications.offer.text")}
        </p>
        <div className="ms-auto flex shrink-0 items-center gap-1">
          <Button variant="quiet" name="later" onClick={onLater} disabled={asking}>
            {t("notifications.offer.later")}
          </Button>
          <Button variant="primary" name="allow" onClick={() => void allow()} busy={asking}>
            {t("notifications.offer.allow")}
          </Button>
        </div>
      </section>
    </div>
  );
}
