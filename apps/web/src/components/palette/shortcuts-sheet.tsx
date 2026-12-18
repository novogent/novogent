import { SHORTCUT_GROUPS, SHORTCUT_KEYS, keyHint } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Fragment } from "react";

import { Sheet } from "@/components/bot-page/sheet";

import { Keys } from "./keys";
import { applePlatform, closeLayer, openLayer } from "./state";

/** Every keyboard shortcut in one sheet, opened with ⌘/Ctrl+/ or from the palette; keyboards only. */
export function ShortcutsSheet({ open }: { open: boolean }) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        // The sheet also closes when the palette takes its place; that must not close the palette.
        if (!next && openLayer() === "shortcuts") closeLayer();
      }}
      title={t("palette.shortcuts.title")}
    >
      {/* Focusable, so the list scrolls by keyboard when it is taller than the sheet. */}
      <div
        data-palette-layer=""
        tabIndex={0}
        className="space-y-6 rounded-xl pb-1 focus-visible:outline-offset-4"
      >
        {SHORTCUT_GROUPS.map((group) => (
          <section key={group.id} aria-labelledby={`shortcuts-${group.id}`} className="space-y-2">
            <h3
              id={`shortcuts-${group.id}`}
              className="px-4 text-footnote font-semibold text-ink-2"
            >
              {t(`palette.shortcuts.groups.${group.id}`)}
            </h3>
            <dl className="card overflow-hidden">
              {group.items.map((item, index) => (
                <div
                  key={`${item.action}-${index}`}
                  className={`flex min-h-11 items-center gap-3 px-4 py-2 ${index > 0 ? "hairline-t" : ""}`}
                >
                  <dt className="min-w-0 flex-1 text-subhead text-ink">
                    {t(`palette.shortcuts.actions.${item.action}`)}
                  </dt>
                  <dd className="flex flex-none items-center gap-1.5">
                    {item.keys.map((combo, at) => (
                      <Fragment key={combo}>
                        {at > 0 ? (
                          <span className="text-caption text-ink-2">
                            {t("palette.shortcuts.or")}
                          </span>
                        ) : null}
                        <Keys combo={combo} />
                      </Fragment>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
            {group.id === "anywhere" ? (
              <p className="px-4 text-footnote text-ink-2">
                {t("palette.shortcuts.newBotNote", {
                  keys: keyHint(SHORTCUT_KEYS.newBot, applePlatform),
                })}
              </p>
            ) : null}
          </section>
        ))}
      </div>
    </Sheet>
  );
}
