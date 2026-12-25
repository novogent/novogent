import type { BusyInput } from "@novogent/api/schemas/bots";
import type { Command } from "@novogent/api/schemas/chat";
import type { SavedMessage } from "@novogent/api/schemas/saved-messages";
import {
  LONG_PASTE_CHARS,
  paletteItems,
  pastedTextName,
  paletteQuery,
  readableLine,
  savedQuery,
  searchSaved,
  withSaved,
  type PaletteItem,
  type SentThing,
  type StagedFile,
} from "@novogent/core";
import { useAttachedFiles, useSavedMessages, type SendWay } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import {
  ChevronDown,
  ChevronUp,
  CornerUpRight,
  Layers,
  ListEnd,
  ListPlus,
  Paperclip,
  Pencil,
  Plus,
  ScanEye,
  SquareSlash,
  X,
} from "lucide-react";
import {
  forwardRef,
  lazy,
  Suspense,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { FileCard } from "@/components/files/file-card";
import { PreparingMarks } from "@/components/marks/preparing";
import { Keys } from "@/components/palette/keys";
import { useFinePointer } from "@/components/palette/state";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/shell/menu";
import { RichField, type RichFieldHandle } from "@/components/rich-field/rich-field";
import { usePageHold } from "@/lib/page-hold";

import { useAtList } from "./at-list";
import {
  composerBox,
  composerField,
  composerRow,
  composerTool,
  ROOM,
  SEND_MENU,
  SendDisc,
  SendPill,
  shortName,
  StopButton,
  type ComposerLayout,
} from "./composer-parts";
import { usePaneId } from "./pane";
import { SavedItems } from "./saved-items";
import { PickSendTime, SendLaterItems } from "./send-later";
import { useShownScreen } from "./shown-screen";

const SavedSheet = lazy(() =>
  import("./saved-sheet").then((module) => ({ default: module.SavedSheet })),
);

/** What "/" offers: the saved messages and the commands, each group under its own heading. */
type Offer = { saved: SavedMessage } | { command: PaletteItem };
/** How many saved messages "/" shows; the sheet has them all. */
const SAVED_SHOWN = 8;

/** The ways a message can go while a reply is written, with the shortcut that picks each. */
const BUSY_WAYS = [
  { how: "redirect", keys: "mod+enter", Icon: CornerUpRight },
  { how: "steer", keys: "mod+shift+enter", Icon: ListPlus },
  { how: "queue", keys: "alt+enter", Icon: ListEnd },
] as const;

export type { SendWay };

const preview = (file: File) => URL.createObjectURL(file);
const release = (address: string) => URL.revokeObjectURL(address);

export interface ComposerHandle {
  focus: () => void;
  /** Files dropped on or pasted into the chat. */
  addFiles: (files: File[]) => void;
  /** Puts text in the field (a draft brought back, a command's prefill, a starter). */
  setText: (text: string) => void;
  /** Takes the picked files out of the box, to go into another chat's. */
  takeFiles: () => File[];
}

export interface ComposerProps {
  /** The wide chat's grey box, or the phone's pill (`ComposerLayout`). */
  layout: ComposerLayout;
  /** The Bot written to, whose chats offer the saved messages kept for it. */
  botId: string;
  /** The topic written in, null in the main chat. */
  topic?: string | null;
  /** Keeps what a pick of the "@" list names beside the words; without it there is no list. */
  onThing?: (thing: SentThing) => void;
  botName: string;
  /** The field's hint, when not the chat's "Message <name>". */
  placeholder?: string;
  /** A likely next message, shown faded while the box is empty; taking it only fills the box. */
  suggestion?: string | null;
  draft: string;
  onDraft: (value: string) => void;
  /** The passages the message quotes, over the field; with any, an empty field can be sent. */
  quotes?: ReactNode;
  busy: boolean;
  /** The Bot is working: the rim light runs. */
  working: boolean;
  editing: boolean;
  /** The message is getting its comments ready to go; the box takes no input meanwhile. */
  preparing?: boolean;
  onStopEditing: () => void;
  /** The Bot's commands, offered as "/" is typed and from "+"; without them neither is. */
  commands?: Command[];
  upload: (file: File) => Promise<StagedFile["upload"]>;
  /** The Bot's choice for a message sent while it writes a reply: what Enter does then. */
  busyInput?: BusyInput;
  /** Sends the field's text and files; `how` is a way the person picked while a reply is written. */
  onSubmit: (text: string, files: StagedFile[], how?: SendWay) => void;
  /** Keeps the message for a time; without it the box has no "Send later". */
  onSendLater?: (text: string, files: StagedFile[], at: number) => void;
  onStop: () => void;
  /** More items for the "+" menu (the Bot's connections, whether it asks first). */
  addItems?: ReactNode;
  /** A dot on "+": something in its menu waits (a connection's sign-in). */
  addDot?: boolean;
  /** Drawn after the tools of a wide box: a state worth seeing at once (asking first is off). */
  chips?: ReactNode;
  /** The chips show something: "+" carries a dot wherever they have no room (`ROOM`, the pill). */
  chipsDot?: boolean;
  /** The microphone that turns speech into text. */
  accessory?: ReactNode;
  /** Drawn before the microphone: how full the chat is. */
  meter?: ReactNode;
}

/** One row of what "/" offers: a command with its name, or a saved message with its words. */
function OfferRow({
  id,
  offer,
  active,
  onPick,
}: {
  id: string;
  offer: Offer;
  active: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation();
  const command = "command" in offer ? offer.command : null;
  const [title, hint] =
    "saved" in offer
      ? [offer.saved.name, readableLine(offer.saved.text) || offer.saved.text]
      : offer.command.own
        ? [t(`chat.commands.${offer.command.name}`), t(`chat.commands.${offer.command.name}Hint`)]
        : [offer.command.name, offer.command.description];
  return (
    <li
      id={id}
      role="option"
      aria-selected={active}
      onMouseDown={(event) => {
        event.preventDefault();
        onPick();
      }}
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5",
        active && "bg-fill-2",
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-subhead font-medium">{title}</span>
        <span className="block truncate text-footnote text-ink-2">{hint}</span>
      </span>
      {command ? <span className="font-mono text-caption text-ink-2">/{command.name}</span> : null}
    </li>
  );
}

/**
 * A chat's composer as the boards draw it (`ComposerLayout`): the field, files, the command palette,
 * "+" with the commands, the Bot's apps and whether it asks first, the microphone and Send. While
 * the Bot works, Send and Enter do what the Bot's setting says, the chevron (or a shortcut) picks
 * one of the other ways, and an empty field offers Stop. A message with files waits for the reply
 * to end. The chevron also sends a request the Bot does in the background, and keeps a message for
 * a time.
 */
export const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer(props, handle) {
  const {
    botId,
    botName,
    draft,
    onDraft,
    busy,
    working,
    editing,
    preparing = false,
    onStopEditing,
    commands,
    upload,
    onSubmit,
    onSendLater,
    onStop,
  } = props;
  const { t } = useTranslation();
  const fieldId = usePaneId("composer");
  const sendMenuId = usePaneId("chat-send-menu");
  const stopId = usePaneId("chat-stop");
  const ref = useRef<RichFieldHandle>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { files, add, remove, take } = useAttachedFiles<File>({ upload, preview, release });
  usePageHold(files.length > 0);
  const [active, setActive] = useState(0);
  const listId = useId();

  const query = paletteQuery(draft);
  const saved = useSavedMessages(botId).here;
  const [savedOpen, setSavedOpen] = useState(false);
  const [pickingTime, setPickingTime] = useState(false);
  const looked = editing ? null : savedQuery(draft);
  const savedOffers: Offer[] =
    looked === null
      ? []
      : searchSaved(saved, looked)
          .slice(0, SAVED_SHOWN)
          .map((message) => ({ saved: message }));
  const commandOffers: Offer[] =
    query === null || commands === undefined
      ? []
      : paletteItems(query, commands)
          .slice(0, 40)
          .map((command) => ({ command }));
  // Once a name is typed a command comes first, so Enter never fills in a message instead of it.
  const groups = (looked ? [commandOffers, savedOffers] : [savedOffers, commandOffers]).filter(
    (group) => group.length > 0,
  );
  const items = groups.flat();
  const paletteOpen = items.length > 0;
  const quotes = editing ? null : props.quotes;
  const empty = draft.trim().length === 0 && files.length === 0 && !quotes;
  const showStop = busy && empty && !editing;
  const suggestion = empty && draft === "" && !busy && !editing ? (props.suggestion ?? null) : null;
  const canChoose = busy && !empty && !editing && query === null;
  const canWait = onSendLater !== undefined && !empty && !editing && query === null;
  const stacked = props.layout === "stacked";
  // The pill rounds fully while it holds one line and nothing above it.
  const [tall, setTall] = useState(false);
  // Files join a reply being written only folded in at its next step, never as a change of course.
  const own = props.busyInput ?? "redirect";
  const chosen: BusyInput = files.length && own === "redirect" ? "queue" : own;
  const fine = useFinePointer();

  useEffect(() => setActive(0), [looked, query]);

  const addFiles = (picked: File[]) => {
    if (!editing && !preparing) add(picked);
  };

  const showScreen = useShownScreen({
    add: (shown) => {
      addFiles(shown);
      ref.current?.focus();
    },
    held: files.map(({ file }) => file),
    open: !editing && !preparing,
  });

  const setText = (text: string) => {
    onDraft(text);
    requestAnimationFrame(() => ref.current?.focus(text.length));
  };

  const { onThing } = props;
  const naming = useAtList({
    id: `${listId}-at`,
    botId,
    topic: props.topic ?? null,
    draft,
    off: onThing === undefined || editing,
    onText: (text, caret) => {
      onDraft(text);
      requestAnimationFrame(() => ref.current?.focus(caret));
    },
    onThing: (thing) => onThing?.(thing),
  });

  const takeFiles = () => {
    for (const { key } of files) remove(key);
    return files.map(({ file }) => file);
  };

  useImperativeHandle(handle, () => ({
    focus: () => ref.current?.focus(),
    addFiles,
    setText,
    takeFiles,
  }));

  const submit = (how?: SendWay) => {
    if (empty || preparing) return;
    const staged = take();
    if (staged) onSubmit(draft, staged, canChoose || how === "background" ? how : undefined);
  };

  const submitLater = (at: number) => {
    if (empty || preparing) return;
    const staged = take();
    if (staged) onSendLater?.(draft, staged, at);
  };

  const pick = (offer: Offer) => {
    if ("saved" in offer) return setText(offer.saved.text);
    onDraft(`/${offer.command.name}${offer.command.takesArgument ? " " : ""}`);
    ref.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.nativeEvent.isComposing || naming.onKey(event)) return;
    if (paletteOpen) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setActive(
          (index) => (index + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length,
        );
        return;
      }
      const chosen = items[active];
      if (
        (event.key === "Tab" || event.key === "Enter") &&
        chosen &&
        ("saved" in chosen || `/${chosen.command.name}` !== draft.trim())
      ) {
        event.preventDefault();
        pick(chosen);
        return;
      }
    }
    if (suggestion && event.key === "Tab" && !event.shiftKey) {
      event.preventDefault();
      setText(suggestion);
      return;
    }
    if (event.key === "Escape" && editing) {
      event.preventDefault();
      event.stopPropagation();
      onStopEditing();
      return;
    }
    if (event.key !== "Enter") return;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const mod = event.metaKey || event.ctrlKey;
    const picked: BusyInput | null = event.altKey
      ? "queue"
      : mod && event.shiftKey
        ? "steer"
        : mod && !coarse
          ? "redirect"
          : null;
    if (picked && canChoose) {
      event.preventDefault();
      submit(files.length && picked === "redirect" ? "queue" : picked);
      return;
    }
    const send = coarse ? event.metaKey || event.ctrlKey : !event.shiftKey;
    if (!send) return;
    event.preventDefault();
    submit();
  };

  const field = (
    <RichField
      ref={ref}
      id={fieldId}
      label={props.placeholder ?? t("chat.placeholder", { name: botName })}
      value={draft}
      onChange={(text, caret) => {
        onDraft(text);
        naming.onType(caret);
      }}
      onCaret={naming.onCaret}
      onBlur={naming.onBlur}
      onKeyDown={onKeyDown}
      onPaste={({ files: pasted, text }) => {
        if (pasted.length) addFiles(pasted);
        else if (text.length > LONG_PASTE_CHARS)
          addFiles([new File([text], pastedTextName(new Date()), { type: "text/plain" })]);
        else return false;
        return true;
      }}
      placeholder={
        suggestion ??
        props.placeholder ??
        t("chat.placeholder", {
          name: shortName(botName),
        })
      }
      list={paletteOpen ? { id: listId, active: `${listId}-${active}` } : naming.field}
      onTall={setTall}
      className={cn(composerField(props.layout), !stacked && "min-w-0 flex-1")}
    />
  );

  const addMenu = (
    <Menu>
      <MenuTrigger
        data-composer="add"
        disabled={editing}
        aria-label={t("chat.composer.addMenu")}
        title={t("chat.composer.addMenu")}
        className={composerTool(props.layout, "raised")}
      >
        <Plus aria-hidden strokeWidth={1.85} />
        {props.addDot || props.chipsDot ? (
          <span
            aria-hidden
            className={cn(
              "absolute end-1 top-1 size-2.5 rounded-full bg-warning ring-2 ring-elevated",
              !props.addDot && stacked && ROOM.chipsDot,
            )}
          />
        ) : null}
      </MenuTrigger>
      <MenuContent side="top" align="start" sideOffset={8} className="max-w-80 min-w-60">
        {stacked ? null : (
          <MenuItem
            data-composer="files"
            icon={<Paperclip aria-hidden />}
            onClick={() => fileRef.current?.click()}
          >
            {t("chat.composer.add")}
          </MenuItem>
        )}
        {showScreen ? (
          <MenuItem data-composer="screen" icon={<ScanEye aria-hidden />} onClick={showScreen}>
            {t("desktop.screen.show")}
          </MenuItem>
        ) : null}
        {commands ? (
          <MenuItem
            data-composer="commands"
            disabled={!empty}
            icon={<SquareSlash aria-hidden />}
            onClick={() => {
              onDraft("/");
              requestAnimationFrame(() => ref.current?.focus());
            }}
          >
            {t("chat.composer.commands")}
          </MenuItem>
        ) : null}
        <SavedItems draft={draft} onOpen={() => setSavedOpen(true)} />
        {props.addItems}
      </MenuContent>
    </Menu>
  );

  /** The ways to send: while the Bot works, how the message joins its reply; at any time, as a
   * request it does in the background or at a time of its own. */
  const waysMenu = (className: string, icon: ReactNode) => (
    <Menu>
      <MenuTrigger
        id={sendMenuId}
        aria-label={t("chat.composer.moreWays")}
        title={t("chat.composer.moreWays")}
        className={className}
      >
        {icon}
      </MenuTrigger>
      <MenuContent
        side="top"
        align="end"
        sideOffset={8}
        className="w-max max-w-[calc(100vw-2rem)] min-w-64"
      >
        {canChoose ? (
          <>
            {BUSY_WAYS.map(({ how, keys, Icon }) => (
              <MenuItem
                key={how}
                data-how={how}
                disabled={files.length > 0 && how === "redirect"}
                onClick={() => submit(how)}
                icon={
                  fine ? (
                    <Keys combo={how === chosen ? "enter" : keys} small />
                  ) : (
                    <Icon aria-hidden />
                  )
                }
              >
                {t(`chat.busyInput.${how}`)}
              </MenuItem>
            ))}
            <MenuSeparator />
          </>
        ) : null}
        <MenuItem
          data-how="background"
          disabled={draft.trim().length === 0 && !quotes}
          onClick={() => submit("background")}
          icon={<Layers aria-hidden />}
        >
          {t("chat.commands.background")}
        </MenuItem>
        {onSendLater ? (
          <>
            <MenuSeparator />
            <SendLaterItems
              disabled={!canWait}
              onSend={submitLater}
              onPick={() => setPickingTime(true)}
            />
          </>
        ) : null}
      </MenuContent>
    </Menu>
  );

  return (
    <div className="relative">
      {paletteOpen ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={t("chat.commands.label")}
          className="glass absolute inset-x-0 bottom-full mb-2 max-h-[min(20.5rem,42dvh)] overflow-y-auto rounded-xl p-1.5 shadow-float"
        >
          {groups.map((group) => {
            const heading =
              group === savedOffers ? t("chat.saved.title") : t("chat.composer.commands");
            const first = group === groups[0] ? 0 : (groups[0]?.length ?? 0);
            return (
              <li key={heading} role="group" aria-label={heading}>
                {savedOffers.length ? (
                  <p aria-hidden className="px-3 pt-1.5 pb-1 text-caption font-medium text-ink-2">
                    {heading}
                  </p>
                ) : null}
                <ul role="none">
                  {group.map((offer, place) => (
                    <OfferRow
                      key={"saved" in offer ? offer.saved.id : offer.command.name}
                      id={`${listId}-${first + place}`}
                      offer={offer}
                      active={first + place === active}
                      onPick={() => pick(offer)}
                    />
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      ) : null}
      {naming.list}
      {savedOpen ? (
        <Suspense fallback={null}>
          <SavedSheet
            botId={botId}
            onPick={(text) => setText(withSaved(draft, text))}
            onClose={() => setSavedOpen(false)}
          />
        </Suspense>
      ) : null}
      {pickingTime ? (
        <PickSendTime onClose={() => setPickingTime(false)} onPick={submitLater} />
      ) : null}
      <p role="status" className="sr-only">
        {suggestion ? t("chat.suggestion.said", { text: suggestion }) : null}
      </p>
      <PreparingMarks on={preparing} focus={() => ref.current?.focus()} />
      <form
        inert={preparing}
        aria-busy={preparing || undefined}
        className={composerBox(
          props.layout,
          tall || files.length > 0 || editing || Boolean(quotes),
          working,
        )}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {editing ? (
          <div className="flex items-center gap-2 self-start rounded-full bg-accent-soft py-1 pe-1 ps-3 text-footnote text-accent">
            <Pencil aria-hidden className="size-3.5" />
            {t("chat.composer.editing")}
            <button
              type="button"
              onClick={onStopEditing}
              aria-label={t("chat.composer.stopEditing")}
              title={t("chat.composer.stopEditing")}
              className="grid size-7 place-items-center rounded-full hover:bg-accent-soft"
            >
              <X aria-hidden className="size-3.5" />
            </button>
          </div>
        ) : null}
        {quotes}
        {files.length ? (
          <ul
            className={cn(
              "flex gap-2 overflow-x-auto",
              stacked ? "pt-2.5 pe-2.5" : "px-2.5 pt-2.5",
            )}
          >
            {files.map((item) => (
              <li key={item.key} className="relative shrink-0 animate-pop">
                {item.preview ? (
                  <img
                    src={item.preview}
                    alt={item.file.name}
                    className="size-16 rounded-xl object-cover"
                  />
                ) : (
                  <FileCard file={item.file} />
                )}
                {!item.staged ? (
                  <span
                    className="absolute inset-0 grid place-items-center rounded-xl bg-scrim"
                    role="status"
                  >
                    <Spinner className="size-5 text-bg" />
                    <span className="sr-only">
                      {t("chat.composer.adding", { name: item.file.name })}
                    </span>
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => remove(item.key)}
                  aria-label={t("chat.composer.remove", { name: item.file.name })}
                  title={t("chat.composer.remove", { name: item.file.name })}
                  className="absolute -top-1.5 -end-1.5 grid size-5.5 place-items-center rounded-full bg-ink text-bg ring-2 ring-elevated"
                >
                  <X aria-hidden className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <input
          ref={fileRef}
          type="file"
          multiple
          hidden
          onChange={(event) => {
            addFiles([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
        {stacked ? field : null}
        <div className={composerRow(props.layout)}>
          {addMenu}
          {stacked ? (
            <>
              <button
                type="button"
                data-composer="files"
                disabled={editing}
                onClick={() => fileRef.current?.click()}
                aria-label={t("chat.composer.add")}
                title={t("chat.composer.add")}
                className={composerTool("stacked", "plain")}
              >
                <Paperclip aria-hidden strokeWidth={1.85} />
              </button>
              {showScreen && !editing ? (
                <button
                  type="button"
                  data-composer="screen"
                  onClick={showScreen}
                  aria-label={t("desktop.screen.show")}
                  title={t("desktop.screen.show")}
                  className={cn(composerTool("stacked", "plain"), ROOM.screen)}
                >
                  <ScanEye aria-hidden strokeWidth={1.85} />
                </button>
              ) : null}
              {editing ? null : <span className={ROOM.chips}>{props.chips}</span>}
              <span className="flex-1" />
            </>
          ) : (
            field
          )}
          {suggestion ? (
            <button
              type="button"
              data-action="use-suggestion"
              aria-label={t("chat.suggestion.useIt", { text: suggestion })}
              onClick={() => setText(suggestion)}
              className="pressable h-8 flex-none rounded-full bg-fill-1 px-3 text-footnote font-medium text-ink-2 hover:bg-fill-2 pointer-coarse:h-11"
            >
              {t("chat.suggestion.use")}
            </button>
          ) : null}
          {editing ? null : (
            <span className={stacked ? ROOM.meter : "contents"}>{props.meter}</span>
          )}
          {/* One place in both layouts, never taken away while words or a reply come in: it holds a
              recording that goes on. The pill shows its microphone only while it is empty. */}
          {props.accessory && !editing ? (
            <span
              className={cn(
                // The recording panel inside takes the box's corners through it.
                "contents rounded-[inherit]",
                !stacked && (showStop || !empty) && "[&>[data-voice=dictate]]:hidden",
              )}
            >
              {props.accessory}
            </span>
          ) : null}
          {showStop ? (
            <StopButton id={stopId} layout={props.layout} label={t("chat.stop")} onStop={onStop} />
          ) : stacked ? (
            <SendPill
              disabled={empty}
              {...(busy && !editing ? { way: t(`chat.busyInput.${chosen}`) } : {})}
              {...(editing
                ? {}
                : { menu: waysMenu(SEND_MENU, <ChevronDown aria-hidden strokeWidth={2.25} />) })}
            />
          ) : empty && !editing && props.accessory ? null : (
            <>
              {canChoose || canWait
                ? waysMenu(
                    composerTool("pill", "plain"),
                    <ChevronUp aria-hidden strokeWidth={2.25} />,
                  )
                : null}
              <SendDisc
                disabled={empty}
                label={busy && !editing ? t(`chat.busyInput.${chosen}`) : t("chat.send")}
              />
            </>
          )}
        </div>
      </form>
    </div>
  );
});
