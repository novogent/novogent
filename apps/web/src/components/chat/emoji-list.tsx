import { useTranslation } from "@novogent/i18n";
import { Button, iconButtonVariants } from "@novogent/ui/components/button";
import { fieldClass } from "@novogent/ui/components/field";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import {
  defaultEmojiDataResolver,
  EmojiPicker,
  useSkinTone,
  type EmojiDataResolver,
  type EmojiPickerListCategoryHeaderProps,
  type EmojiPickerListEmojiProps,
  type EmojiPickerListRowProps,
  type SkinTone,
} from "frimousse";
import { useCallback, useState } from "react";

import { useFinePointer } from "@/components/palette/state";
import { browserStorage } from "@/components/shell/browser";
import {
  Menu,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@/components/shell/menu";

// The one module that imports frimousse; the reaction button loads it on the first "+" press.
// `__EMOJIBASE_URL__` is the folder the web app serves the Emojibase files from (vite.config.ts).
declare const __EMOJIBASE_URL__: string;

const SKIN_TONES = ["none", "light", "medium-light", "medium", "medium-dark", "dark"] as const;
const SKIN_TONE_KEY = "novogent:reaction-skin-tone";
const isSkinTone = (value: unknown): value is SkinTone =>
  (SKIN_TONES as readonly unknown[]).includes(value);
const storedSkinTone = (): SkinTone => {
  const value = browserStorage.getItem(SKIN_TONE_KEY);
  return isSkinTone(value) ? value : "none";
};

/** Emojibase's groups in their order, as the catalog's keys; group 2 (skin tone parts) never shows. */
const GROUPS = [
  "smileys",
  "people",
  null,
  "nature",
  "food",
  "travel",
  "activities",
  "objects",
  "symbols",
  "flags",
] as const;
type EmojiGroup = NonNullable<(typeof GROUPS)[number]>;
const isGroup = (label: string): label is EmojiGroup =>
  (GROUPS as readonly (string | null)[]).includes(label);

/**
 * Every emoji the device can draw, by group, with search, a skin tone this device keeps and, for a
 * mouse, the hovered emoji's name under the list. A finger gets bigger cells and fewer columns.
 */
export function EmojiList({ onPick }: { onPick: (emoji: string) => void }) {
  const { t } = useTranslation();
  const fine = useFinePointer();
  const [skinTone] = useState(storedSkinTone);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // The English dataset with each group's catalog key as its label, which the header translates.
  const resolve = useCallback<EmojiDataResolver>(async (_locale, options) => {
    try {
      const data = await defaultEmojiDataResolver("en", options);
      return {
        ...data,
        categories: data.categories.map((category) => ({
          index: category.index,
          label: GROUPS[category.index] ?? category.label,
        })),
      };
    } catch (error) {
      if (!options.signal?.aborted) setFailed(true);
      throw error;
    }
  }, []);
  if (failed)
    return (
      <div className="flex w-80 flex-col items-center gap-3 p-6 text-center">
        <p className="text-subhead text-ink-2">{t("chat.emoji.failed")}</p>
        <Button
          size="sm"
          onClick={() => {
            setFailed(false);
            setAttempt((each) => each + 1);
          }}
        >
          {t("common.retry")}
        </Button>
      </div>
    );
  return (
    <EmojiPicker.Root
      key={attempt}
      locale="en"
      emojibaseUrl={__EMOJIBASE_URL__}
      resolveEmojiData={resolve}
      columns={fine ? 9 : 7}
      skinTone={skinTone}
      onEmojiSelect={({ emoji }) => onPick(emoji)}
      className={cn(
        "flex h-96 max-h-(--available-height) max-w-(--available-width) flex-col",
        fine ? "w-88" : "w-80",
      )}
    >
      <div className="flex items-center gap-1 p-1.5">
        <EmojiPicker.Search
          autoFocus
          aria-label={t("chat.emoji.search")}
          placeholder={t("chat.emoji.search")}
          className={cn(fieldClass, "h-control-field")}
        />
        <SkinTones />
      </div>
      <EmojiPicker.Viewport className="relative flex-1 outline-none">
        <EmojiPicker.Loading className="absolute inset-0 grid place-items-center text-ink-2">
          <Spinner />
          <span className="sr-only">{t("chat.emoji.loading")}</span>
        </EmojiPicker.Loading>
        <EmojiPicker.Empty className="absolute inset-0 grid place-items-center px-6 text-center text-subhead text-ink-2">
          {({ search }) => t("chat.emoji.none", { search })}
        </EmojiPicker.Empty>
        <EmojiPicker.List
          className={cn(
            "pb-1.5 select-none",
            fine ? "[&_[frimousse-emoji]]:size-9" : "[&_[frimousse-emoji]]:size-11",
          )}
          components={{ CategoryHeader, Row, Emoji }}
        />
      </EmojiPicker.Viewport>
      {fine ? (
        <EmojiPicker.ActiveEmoji>
          {({ emoji }) => (
            <div className="flex h-11 items-center gap-2 border-t border-line px-3">
              {emoji ? (
                <>
                  <span aria-hidden className="text-title">
                    {emoji.emoji}
                  </span>
                  <span className="truncate text-footnote text-ink-2">{emoji.label}</span>
                </>
              ) : (
                <span className="text-footnote text-ink-2">{t("chat.emoji.pick")}</span>
              )}
            </div>
          )}
        </EmojiPicker.ActiveEmoji>
      ) : null}
    </EmojiPicker.Root>
  );
}

function CategoryHeader({ category, className, ...props }: EmojiPickerListCategoryHeaderProps) {
  const { t } = useTranslation();
  return (
    <div
      {...props}
      className={cn("bg-elevated px-2.5 pt-2 pb-1 text-caption font-medium text-ink-2", className)}
    >
      {isGroup(category.label) ? t(`chat.emoji.groups.${category.label}`) : category.label}
    </div>
  );
}

// frimousse counts rows and columns from 0; ARIA counts them from 1.
const fromOne = (index: number | undefined) => (index === undefined ? undefined : index + 1);

function Row({ className, children, "aria-rowindex": row, ...props }: EmojiPickerListRowProps) {
  return (
    <div {...props} aria-rowindex={fromOne(row)} className={cn("justify-center", className)}>
      {children}
    </div>
  );
}

/** One emoji of the list; its size comes from the list (a cell per column of the picker's width). */
function Emoji({ emoji, className, "aria-colindex": column, ...props }: EmojiPickerListEmojiProps) {
  return (
    <button
      type="button"
      {...props}
      aria-colindex={fromOne(column)}
      className={cn(
        "pressable grid place-items-center rounded-md text-title data-active:bg-fill-2",
        className,
      )}
    >
      {emoji.emoji}
    </button>
  );
}

/** The skin tone for the emoji that have them, kept on this device for the next picker. */
function SkinTones() {
  const { t } = useTranslation();
  const [skinTone, setSkinTone, variations] = useSkinTone();
  const current = variations.find((each) => each.skinTone === skinTone)?.emoji;
  return (
    <Menu>
      <MenuTrigger
        aria-label={t("chat.emoji.skinTone")}
        title={t("chat.emoji.skinTone")}
        className={cn(iconButtonVariants({ size: "lg" }), "text-title")}
      >
        {current}
      </MenuTrigger>
      <MenuContent align="end">
        <MenuRadioGroup
          value={skinTone}
          onValueChange={(next: unknown) => {
            if (!isSkinTone(next)) return;
            setSkinTone(next);
            browserStorage.setItem(SKIN_TONE_KEY, next);
          }}
        >
          {variations.map((each) => (
            <MenuRadioItem key={each.skinTone} value={each.skinTone}>
              <span aria-hidden className="text-body">
                {each.emoji}
              </span>
              {t(`chat.emoji.tones.${each.skinTone}`)}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
