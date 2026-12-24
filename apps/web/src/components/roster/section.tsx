import { PINNED_PLACE, type RosterBlock } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { IconButton, iconButtonVariants } from "@novogent/ui/components/button";
import { fieldClass } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { Check, ChevronRight, Ellipsis } from "lucide-react";
import { useId, useState, type FormEvent, type MouseEventHandler } from "react";

import { BotFace } from "@/components/bot-face";
import { deferPopup } from "@/components/deferred-popup";
import { useShell } from "@/components/shell/shell-context";

import type { Density } from "./row";
import { useLongPress } from "./use-long-press";
import { useSectionActions } from "./use-section-actions";

const Menu = deferPopup("menu", () =>
  import("./section-menu").then((module) => module.SectionMenuPopup),
);

/**
 * A block's header: a section's name, "Pinned" over the chats the person pinned, or "Other chats"
 * over the Bots on no section once a block comes before them. The name folds the block open and closed for the person; folded, it shows who
 * is in it and whether anything there is new. A pointer drags it by the header (`handleRef`); its
 * menu moves it up or down, and renames and deletes a section.
 */
export function SectionHead({
  block,
  up,
  down,
  density,
  first,
  handleRef,
  onClickCapture,
}: {
  block: RosterBlock;
  /** The places to move it to, one block up and one down; null at either end. */
  up: number | null;
  down: number | null;
  density: Density;
  first: boolean;
  handleRef?: (element: Element | null) => void;
  /** Swallows the click that ends a drag. */
  onClickCapture?: MouseEventHandler;
}) {
  const { t } = useTranslation();
  const { roster, layout, naming } = useShell();
  const [menu, setMenu] = useState(false);
  const press = useLongPress(() => setMenu(true));
  const roomy = density === "roomy";
  const { section, folded, members, unread } = block;
  const name = section?.name ?? t(block.id === PINNED_PLACE ? "sections.pinned" : "sections.loose");
  const editable = section !== null && roster.canSort;
  const hasMenu = up !== null || down !== null || editable;

  if (section && naming?.mode === "rename" && naming.id === section.id) {
    return <SectionNameField density={density} initial={naming.name} first={first} />;
  }

  return (
    <div
      ref={handleRef}
      data-section={block.id}
      onClickCapture={onClickCapture}
      className={cn(
        "group/row relative",
        roomy ? (first ? "pt-1" : "pt-4") : first ? "pt-0.5" : "pt-3",
      )}
      onContextMenu={(event) => {
        if (!hasMenu) return;
        event.preventDefault();
        setMenu(true);
      }}
    >
      <h3>
        <button
          type="button"
          aria-expanded={!folded}
          {...press}
          onClick={(event) => {
            press.onClick(event);
            if (!event.defaultPrevented) layout.setFolded(block.id, !folded);
          }}
          className={cn(
            "flex w-full items-center gap-2 text-start transition-colors duration-150 select-none [-webkit-touch-callout:none]",
            roomy
              ? "min-h-11 ps-5 active:bg-fill-1"
              : "min-h-8 rounded-lg ps-4 hover:bg-fill-1 focus-visible:-outline-offset-2 active:bg-fill-2",
            // Room for the menu's button, where there is one.
            hasMenu ? (roomy ? "pe-14" : "pe-11") : roomy ? "pe-5" : "pe-4",
            menu && "bg-fill-2",
          )}
        >
          <span
            className={cn(
              "min-w-0 flex-1 truncate font-semibold text-ink-2",
              roomy ? "text-footnote" : "text-caption",
            )}
          >
            {name}
          </span>
          {folded ? (
            <span className="flex flex-none animate-fade items-center gap-1.5">
              <span aria-hidden className="flex -space-x-1">
                {members.slice(0, roomy ? 5 : 4).map((row) => (
                  <BotFace
                    key={row.id}
                    botId={row.id}
                    hue={hueForBot(row.bot)}
                    size={roomy ? 22 : 18}
                    state={row.face}
                  />
                ))}
              </span>
              {members.length > (roomy ? 5 : 4) ? (
                <span aria-hidden className="text-caption text-ink-2 tabular-nums">
                  +{members.length - (roomy ? 5 : 4)}
                </span>
              ) : null}
              {unread > 0 ? (
                <>
                  <span
                    aria-hidden
                    className={cn("rounded-full bg-accent", roomy ? "size-2.5" : "size-2")}
                  />
                  <span className="sr-only">{t("sections.unread", { count: unread })}</span>
                </>
              ) : null}
            </span>
          ) : null}
          <ChevronRight
            aria-hidden
            className={cn(
              "size-4 flex-none text-ink-3 transition-transform duration-200 ease-out",
              !folded && "rotate-90 rtl:-rotate-90",
            )}
            strokeWidth={2.25}
          />
        </button>
      </h3>
      {hasMenu ? (
        <Menu
          block={block}
          up={up}
          down={down}
          editable={editable}
          open={menu}
          onOpenChange={setMenu}
          trigger={{
            "data-section-menu": "",
            "aria-label": t("sections.more", { name }),
            title: t("sections.more", { name }),
            className: cn(
              iconButtonVariants({ size: "sm" }),
              "absolute bottom-0",
              "opacity-0 transition-opacity duration-150 group-hover/row:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100",
              "pointer-coarse:pointer-events-none",
              roomy ? "end-3 size-11" : "end-1.5",
            ),
            children: <Ellipsis strokeWidth={2} aria-hidden />,
          }}
        />
      ) : null}
    </div>
  );
}

/** What an empty section says, worded for how this device moves things. */
export function EmptySection({ density }: { density: Density }) {
  const { t } = useTranslation();
  return (
    <p
      className={cn(
        "text-ink-2",
        density === "roomy" ? "px-5 pt-1 pb-3 text-footnote" : "px-4 pt-0.5 pb-2 text-caption",
      )}
    >
      <span className="pointer-coarse:hidden">{t("sections.emptyPointer")}</span>
      <span className="hidden pointer-coarse:inline">{t("sections.emptyTouch")}</span>
    </p>
  );
}

/**
 * Names a section in place: a new one appears at the end of the roster with this field, and a
 * rename swaps the header for it. Enter or leaving the field keeps the name; Escape drops it.
 */
export function SectionNameField({
  density,
  initial = "",
  first = false,
}: {
  density: Density;
  initial?: string;
  first?: boolean;
}) {
  const { t } = useTranslation();
  const { naming, setNaming } = useShell();
  const actions = useSectionActions();
  const [name, setName] = useState(initial);
  const id = useId();
  const roomy = density === "roomy";

  const done = () => {
    const current = naming;
    const clean = name.trim();
    setNaming(null);
    if (!current || !clean) return;
    if (current.mode === "new") void actions.create(clean, current.botIds);
    else if (clean !== current.name) void actions.rename(current.id, clean);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    done();
  };

  return (
    <form
      data-section-name=""
      onSubmit={submit}
      className={cn(
        "flex items-center gap-2",
        roomy ? (first ? "px-5 pt-1" : "px-5 pt-4") : first ? "px-2 pt-0.5" : "px-2 pt-3",
      )}
    >
      <label htmlFor={id} className="sr-only">
        {t("sections.name")}
      </label>
      <input
        id={id}
        // A field that appears because the person asked for it takes the keyboard at once.
        // oxlint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        value={name}
        maxLength={40}
        placeholder={t("sections.placeholder")}
        onChange={(event) => setName(event.target.value)}
        onBlur={done}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            setNaming(null);
          }
        }}
        className={cn(
          fieldClass,
          "flex-1 px-3 font-semibold focus:bg-fill-2",
          roomy ? "h-11" : "h-9 text-subhead",
        )}
      />
      <IconButton
        type="submit"
        variant="filled"
        size={roomy ? "lg" : "sm"}
        label={t("sections.save")}
        // Saving by the button must not first count as leaving the field.
        onMouseDown={(event) => event.preventDefault()}
        className={roomy ? "[&_svg]:size-4.5" : "size-9 [&_svg]:size-4.5"}
      >
        <Check strokeWidth={2.25} aria-hidden />
      </IconButton>
    </form>
  );
}
