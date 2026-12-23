import type { BusyInput } from "@novogent/api/schemas/bots";
import type { Command } from "@novogent/api/schemas/chat";
import {
  checkAttachments,
  fileSize,
  isImageType,
  LONG_PASTE_CHARS,
  paletteItems,
  pastedTextName,
  paletteQuery,
  type PaletteItem,
  type StagedFile,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import {
  ChevronDown,
  ChevronUp,
  CornerUpRight,
  FileText,
  Layers,
  ListEnd,
  ListPlus,
  Paperclip,
  Pencil,
  Plus,
  SquareSlash,
  X,
} from "lucide-react";
import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { Keys } from "@/components/palette/keys";
import { useFinePointer } from "@/components/palette/state";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/shell/menu";
import { usePageHold } from "@/lib/page-hold";

import {
  composerBox,
  composerField,
  composerRow,
  composerTool,
  FIELD_LINE_PX,
  FIELD_LINES,
  FIELD_PAD_PX,
  ROOM,
  SEND_MENU,
  SendDisc,
  SendPill,
  shortName,
  StopButton,
  type ComposerLayout,
} from "./composer-parts";
import { usePaneId } from "./pane";

/** The ways a message can go while a reply is written, with the shortcut that picks each. */
const BUSY_WAYS = [
  { how: "redirect", keys: "mod+enter", Icon: CornerUpRight },
  { how: "steer", keys: "mod+shift+enter", Icon: ListPlus },
  { how: "queue", keys: "alt+enter", Icon: ListEnd },
] as const;

/** How a message goes while a reply is written, or as a request the Bot does in the background. */
export type SendWay = BusyInput | "background";

interface Attached {
  key: string;
  file: File;
  preview?: string;
  staged?: StagedFile;
}

export interface ComposerHandle {
  focus: () => void;
  /** Files dropped on or pasted into the chat. */
  addFiles: (files: File[]) => void;
  /** Puts text in the field (a draft brought back, a command's prefill, a starter). */
  setText: (text: string) => void;
}

export interface ComposerProps {
  /** The wide chat's grey box, or the phone's pill (`ComposerLayout`). */
  layout: ComposerLayout;
  botName: string;
  /** The field's hint, when not the chat's "Message <name>". */
  placeholder?: string;
  draft: string;
  onDraft: (value: string) => void;
  busy: boolean;
  /** The Bot is working: the rim light runs. */
  working: boolean;
  editing: boolean;
  onStopEditing: () => void;
  /** The Bot's commands, offered as "/" is typed and from "+"; without them neither is. */
  commands?: Command[];
  upload: (file: File) => Promise<StagedFile["upload"]>;
  /** The Bot's choice for a message sent while it writes a reply: what Enter does then. */
  busyInput?: BusyInput;
  /** Sends the field's text and files; `how` is a way the person picked while a reply is written. */
  onSubmit: (text: string, files: StagedFile[], how?: SendWay) => void;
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

/**
 * A chat's composer as the boards draw it (`ComposerLayout`): the field, files, the command palette,
 * "+" with the commands, the Bot's apps and whether it asks first, the microphone and Send. While
 * the Bot works, Send and Enter do what the Bot's setting says, the chevron (or a shortcut) picks
 * one of the other ways, and an empty field offers Stop. A message with files waits for the reply
 * to end. The chevron also sends a request the Bot does in the background.
 */
export const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer(props, handle) {
  const {
    botName,
    draft,
    onDraft,
    busy,
    working,
    editing,
    onStopEditing,
    commands,
    upload,
    onSubmit,
    onStop,
  } = props;
  const { t, i18n } = useTranslation();
  const fieldId = usePaneId("composer");
  const sendMenuId = usePaneId("chat-send-menu");
  const stopId = usePaneId("chat-stop");
  const ref = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<Attached[]>([]);
  usePageHold(files.length > 0);
  const [active, setActive] = useState(0);
  const listId = useId();
  const counter = useRef(0);

  const query = paletteQuery(draft);
  const items =
    query === null || commands === undefined ? [] : paletteItems(query, commands).slice(0, 40);
  const paletteOpen = items.length > 0;
  const uploading = files.some((file) => !file.staged);
  const empty = draft.trim().length === 0 && files.length === 0;
  const showStop = busy && empty && !editing;
  const canChoose = busy && !empty && !editing && query === null;
  const stacked = props.layout === "stacked";
  // The pill rounds fully while it holds one line and nothing above it.
  const [tall, setTall] = useState(false);
  // Files join a reply being written only folded in at its next step, never as a change of course.
  const own = props.busyInput ?? "redirect";
  const chosen: BusyInput = files.length && own === "redirect" ? "queue" : own;
  const fine = useFinePointer();

  useEffect(() => setActive(0), [query]);
  // Previews of files still in the strip go when the composer does; a removed file revokes its own.
  const filesRef = useRef(files);
  filesRef.current = files;
  useEffect(
    () => () => {
      for (const file of filesRef.current) if (file.preview) URL.revokeObjectURL(file.preview);
    },
    [],
  );

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const pad = FIELD_PAD_PX[props.layout];
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, FIELD_LINES * FIELD_LINE_PX + pad)}px`;
    setTall(el.scrollHeight > FIELD_LINE_PX + pad + 2);
  }, [draft, props.layout]);

  const addFiles = (picked: File[]) => {
    if (editing || picked.length === 0) return;
    const { accepted, refused } = checkAttachments(picked, files.length);
    for (const { file, problem } of refused) {
      toast.error(
        problem === "tooMany"
          ? t("chat.composer.tooMany")
          : t(`chat.composer.${problem}`, { name: file.name }),
      );
    }
    const added: Attached[] = accepted.map((file) => {
      counter.current += 1;
      return {
        key: `${counter.current}-${file.name}`,
        file,
        ...(isImageType(file.type) ? { preview: URL.createObjectURL(file) } : {}),
      };
    });
    setFiles((all) => [...all, ...added]);
    for (const item of added) {
      upload(item.file).then(
        (staged) =>
          setFiles((all) =>
            all.map((each) =>
              each.key === item.key
                ? {
                    ...each,
                    staged: {
                      upload: staged,
                      local: {
                        kind: staged.kind,
                        name: item.file.name,
                        ...(item.preview ? { preview: item.preview } : {}),
                      },
                    },
                  }
                : each,
            ),
          ),
        () => {
          toast.error(t("chat.composer.uploadFailed", { name: item.file.name }));
          remove(item.key);
        },
      );
    }
  };

  const remove = (key: string) =>
    setFiles((all) => {
      const gone = all.find((each) => each.key === key);
      if (gone?.preview) URL.revokeObjectURL(gone.preview);
      return all.filter((each) => each.key !== key);
    });

  useImperativeHandle(handle, () => ({
    focus: () => ref.current?.focus(),
    addFiles,
    setText: (text: string) => {
      onDraft(text);
      requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(text.length, text.length);
      });
    },
  }));

  const submit = (how?: SendWay) => {
    if (empty) return;
    if (uploading) {
      toast(t("chat.composer.stillAdding"));
      return;
    }
    const staged = files.flatMap((file) => (file.staged ? [file.staged] : []));
    onSubmit(draft, staged, canChoose || how === "background" ? how : undefined);
    // Previews stay with the sent message; only the strip is cleared.
    setFiles([]);
  };

  const pick = (item: PaletteItem) => {
    onDraft(`/${item.name}${item.takesArgument ? " " : ""}`);
    ref.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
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
        `/${chosen.name}` !== draft.trim()
      ) {
        event.preventDefault();
        pick(chosen);
        return;
      }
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
    <textarea
      id={fieldId}
      data-draft-kept=""
      ref={ref}
      rows={1}
      value={draft}
      onChange={(event) => onDraft(event.target.value)}
      onKeyDown={onKeyDown}
      onPaste={(event) => {
        const pasted = [...event.clipboardData.files];
        const text = event.clipboardData.getData("text/plain");
        if (pasted.length) {
          event.preventDefault();
          addFiles(pasted);
        } else if (text.length > LONG_PASTE_CHARS) {
          event.preventDefault();
          addFiles([new File([text], pastedTextName(new Date()), { type: "text/plain" })]);
        }
      }}
      placeholder={
        props.placeholder ??
        t("chat.placeholder", {
          name: shortName(botName),
        })
      }
      enterKeyHint="send"
      role={paletteOpen ? "combobox" : undefined}
      aria-expanded={paletteOpen || undefined}
      aria-controls={paletteOpen ? listId : undefined}
      aria-activedescendant={paletteOpen ? `${listId}-${active}` : undefined}
      aria-autocomplete={paletteOpen ? "list" : undefined}
      className={cn(
        composerField(props.layout),
        "max-h-[216px] bg-transparent outline-none placeholder:truncate placeholder:text-ink-3",
        !stacked && "min-w-0 flex-1",
      )}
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
        {props.addItems}
      </MenuContent>
    </Menu>
  );

  /** The ways to send: while the Bot works, how the message joins its reply; at any time, as a
   * request it does in the background. */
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
          disabled={draft.trim().length === 0}
          onClick={() => submit("background")}
          icon={<Layers aria-hidden />}
        >
          {t("chat.commands.background")}
        </MenuItem>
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
          {items.map((item, index) => (
            <li
              key={item.name}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => {
                event.preventDefault();
                pick(item);
              }}
              className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 ${index === active ? "bg-fill-2" : ""}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-subhead font-medium">
                  {item.own ? t(`chat.commands.${item.name}`) : item.name}
                </span>
                <span className="block truncate text-footnote text-ink-2">
                  {item.own ? t(`chat.commands.${item.name}Hint`) : item.description}
                </span>
              </span>
              <span className="font-mono text-caption text-ink-2">/{item.name}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className={composerBox(props.layout, tall || files.length > 0 || editing, working)}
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
        {files.length ? (
          <ul className={cn("flex gap-2 overflow-x-auto", !stacked && "px-1 pt-1")}>
            {files.map((item) => (
              <li key={item.key} className="relative shrink-0 animate-pop">
                {item.preview ? (
                  <img
                    src={item.preview}
                    alt={item.file.name}
                    className="size-16 rounded-xl object-cover"
                  />
                ) : (
                  <span className="flex h-16 w-52 items-center gap-2 rounded-xl bg-fill-1 px-3">
                    <FileText aria-hidden className="size-5 shrink-0 text-accent" />
                    <span className="min-w-0">
                      <span className="block truncate text-footnote font-medium">
                        {item.file.name}
                      </span>
                      <span className="block text-caption text-ink-2">
                        {fileSize(item.file.size, i18n.language)}
                      </span>
                    </span>
                  </span>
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
        <label className="sr-only" htmlFor={fieldId}>
          {props.placeholder ?? t("chat.placeholder", { name: botName })}
        </label>
        {stacked ? (
          <>
            {field}
            <div className={composerRow("stacked")}>
              {addMenu}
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
              {editing ? null : <span className={ROOM.chips}>{props.chips}</span>}
              <span className="flex-1" />
              {editing ? null : <span className={ROOM.meter}>{props.meter}</span>}
              {editing ? null : props.accessory}
              {showStop ? (
                <StopButton id={stopId} layout="stacked" label={t("chat.stop")} onStop={onStop} />
              ) : (
                <SendPill
                  disabled={empty}
                  {...(busy && !editing ? { way: t(`chat.busyInput.${chosen}`) } : {})}
                  {...(editing
                    ? {}
                    : {
                        menu: waysMenu(SEND_MENU, <ChevronDown aria-hidden strokeWidth={2.25} />),
                      })}
                />
              )}
            </div>
          </>
        ) : (
          <div className={composerRow("pill")}>
            {addMenu}
            {field}
            {editing ? null : props.meter}
            {showStop ? (
              <StopButton id={stopId} layout="pill" label={t("chat.stop")} onStop={onStop} />
            ) : empty && !editing && props.accessory ? (
              props.accessory
            ) : (
              <>
                {canChoose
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
        )}
      </form>
    </div>
  );
});
