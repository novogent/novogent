import {
  activeMention,
  insertMention,
  LONG_PASTE_CHARS,
  mentionOptions,
  mentionRanges,
  mentionWord,
  pastedTextName,
  type GroupUpload,
  type MentionOption,
} from "@novogent/core";
import { useGroupFileCheck, type MemberView } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronDown, ChevronUp, Paperclip, ScanEye, Users } from "lucide-react";
import {
  forwardRef,
  useId,
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { BotFace } from "@/components/bot-face";
import { PickedFiles, usePickedFiles } from "@/components/files/picked-files";
import { PreparingMarks } from "@/components/marks/preparing";
import { MachineLabel, MachineStatus, type MachineText } from "@/components/roster/machines";

import {
  composerBox,
  composerField,
  composerRow,
  composerTool,
  SEND_MENU,
  SendDisc,
  SendPill,
  StopButton,
  type ComposerLayout,
} from "@/components/chat/composer-parts";
import { PickSendTime, SendLaterItems } from "@/components/chat/send-later";
import { useShownScreen } from "@/components/chat/shown-screen";
import { Menu, MenuContent, MenuTrigger } from "@/components/shell/menu";

import { RichField, type RichFieldHandle } from "@/components/rich-field/rich-field";

/** The reserved word Hermes reads as the whole group, in every language. */
const EVERYONE = "everyone";

export interface RoomComposerHandle {
  focus: () => void;
  setText: (text: string) => void;
  addFiles: (files: readonly File[]) => void;
}

/**
 * The group's composer, in a chat's drawn box or pill: the text field, where a typed "@" opens a
 * picker of the members (everyone first) and chosen names are tinted in that Bot's colour; Send,
 * naming whoever will answer, or Stop while the group works and the field is empty.
 */
export const RoomComposer = forwardRef<
  RoomComposerHandle,
  {
    /** The wide chat's grey box, or the phone's pill (`ComposerLayout`). */
    layout: ComposerLayout;
    members: readonly MemberView[];
    machines: ReadonlyMap<string, MachineText>;
    draft: string;
    onDraft: (value: string) => void;
    /** The passages the message quotes, over the field; with any, an empty field can be sent. */
    quotes?: ReactNode;
    /** The group works: the rim light runs and an empty field offers Stop. */
    working: boolean;
    /** "Send to <names>" when the message asks some members; absent when it asks everyone. */
    sendTo?: string;
    /** The message is getting its comments ready to go; the box takes no input meanwhile. */
    preparing?: boolean;
    /** False or null when the message was not taken; its files then stay here. */
    onSubmit: (
      text: string,
      files: GroupUpload[],
      /** Keeps the message for this time instead (epoch ms). */
      at?: number,
    ) => boolean | Promise<boolean | null>;
    onStop: () => void;
  }
>(function RoomComposer(
  {
    layout,
    members,
    machines,
    draft,
    onDraft,
    quotes,
    working,
    sendTo,
    preparing = false,
    onSubmit,
    onStop,
  },
  handle,
) {
  const { t } = useTranslation();
  const picked = usePickedFiles();
  const fileRef = useRef<HTMLInputElement>(null);
  const noFilesId = useId();
  const noFiles = members.some((member) => member.elsewhere);
  const check = useGroupFileCheck(noFiles);
  const field = useRef<RichFieldHandle>(null);
  const listId = useId();
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [closedAt, setClosedAt] = useState<number | null>(null);

  const mention = activeMention(draft, caret);
  const options = mention ? mentionOptions(mention.query, members) : [];
  const open = mention !== null && options.length > 0 && closedAt !== mention.start;
  const empty = draft.trim().length === 0 && picked.files.length === 0 && !quotes;
  const stacked = layout === "stacked";
  const [tall, setTall] = useState(false);
  const [pickingTime, setPickingTime] = useState(false);

  const tints = useCallback(
    (text: string) =>
      mentionRanges(text, members).map(({ start, end, member }) => ({
        start,
        end,
        ...(member ? { hue: member.hue } : {}),
      })),
    [members],
  );

  const place = (text: string, at: number) => {
    onDraft(text);
    requestAnimationFrame(() => {
      field.current?.focus(at);
      setCaret(at);
    });
  };

  const addFiles = (files: readonly File[]) => {
    if (preparing) return;
    picked.add(
      check(
        [...files],
        picked.files.map(({ file }) => file),
      ),
    );
  };

  const showScreen = useShownScreen({
    add: (shown) => {
      addFiles(shown);
      field.current?.focus();
    },
    held: picked.files.map(({ file }) => file),
    open: !preparing,
    // Quick chat, which the shortcut opens, is a chat with one Bot.
    shortcut: false,
  });

  useImperativeHandle(handle, () => ({
    focus: () => field.current?.focus(),
    setText: (text: string) => place(text, text.length),
    addFiles,
  }));

  const pick = (option: MentionOption<MemberView>) => {
    if (!mention) return;
    const next = insertMention(
      draft,
      { start: mention.start, caret },
      option.kind === "everyone" ? EVERYONE : mentionWord(option.member, members),
    );
    setActive(0);
    place(next.text, next.caret);
  };

  const submit = (at?: number) => {
    if (empty || preparing) return;
    const files = picked.files.map(({ file, preview }) => ({
      file,
      ...(preview ? { preview } : {}),
    }));
    const taken = onSubmit(draft, files, at);
    if (typeof taken !== "boolean") void taken.then((went) => went && picked.take());
    else if (taken) picked.take();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (open) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : options.length - 1;
        setActive((index) => (index + step) % options.length);
        return;
      }
      const chosen = options[Math.min(active, options.length - 1)];
      if ((event.key === "Enter" || event.key === "Tab") && chosen) {
        event.preventDefault();
        pick(chosen);
        return;
      }
      if (event.key === "Escape") {
        // The picker is the top layer: Esc closes it before anything else hears it.
        event.preventDefault();
        event.stopPropagation();
        setClosedAt(mention?.start ?? null);
        return;
      }
    }
    if (event.key !== "Enter") return;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const send = coarse ? event.metaKey || event.ctrlKey : !event.shiftKey;
    if (!send) return;
    event.preventDefault();
    submit();
  };

  const activeOption = open ? Math.min(active, options.length - 1) : -1;

  const fieldBlock = (
    <RichField
      ref={field}
      id="group-composer"
      label={t("groups.placeholder")}
      value={draft}
      onChange={(text, at) => {
        onDraft(text);
        setCaret(at);
        setClosedAt(null);
      }}
      onCaret={setCaret}
      onKeyDown={onKeyDown}
      onPaste={({ files, text }) => {
        if (files.length) addFiles(files);
        else if (text.length > LONG_PASTE_CHARS && !noFiles)
          addFiles([new File([text], pastedTextName(new Date()), { type: "text/plain" })]);
        else return false;
        return true;
      }}
      tints={tints}
      onBlur={() => setClosedAt(mention?.start ?? null)}
      onFocus={() => setClosedAt(null)}
      placeholder={t("groups.placeholder")}
      list={open ? { id: listId, active: `${listId}-${activeOption}` } : undefined}
      onTall={setTall}
      className={cn(composerField(layout), !stacked && "min-w-0 flex-1")}
    />
  );
  const stop =
    working && empty ? (
      <StopButton id="group-stop" layout={layout} label={t("groups.stop")} onStop={onStop} />
    ) : null;

  const later = (className: string, icon: ReactNode) => (
    <Menu>
      <MenuTrigger
        id="group-send-menu"
        aria-label={t("chat.composer.moreWays")}
        title={t("chat.composer.moreWays")}
        className={className}
      >
        {icon}
      </MenuTrigger>
      <MenuContent side="top" align="end" sideOffset={8} className="min-w-64">
        <SendLaterItems disabled={empty} onSend={submit} onPick={() => setPickingTime(true)} />
      </MenuContent>
    </Menu>
  );

  const attach = (
    <>
      <button
        id="group-files"
        type="button"
        disabled={noFiles}
        onClick={() => fileRef.current?.click()}
        aria-label={t("groups.files.add")}
        aria-describedby={noFiles ? noFilesId : undefined}
        title={t("groups.files.add")}
        className={composerTool(layout, "plain")}
      >
        <Paperclip aria-hidden strokeWidth={1.85} />
      </button>
      {showScreen ? (
        <button
          id="group-screen"
          type="button"
          disabled={noFiles}
          onClick={showScreen}
          aria-label={t("desktop.screen.show")}
          aria-describedby={noFiles ? noFilesId : undefined}
          title={t("desktop.screen.show")}
          className={composerTool(layout, "plain")}
        >
          <ScanEye aria-hidden strokeWidth={1.85} />
        </button>
      ) : null}
    </>
  );

  return (
    <div className="relative">
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={t("groups.picker.label")}
          className="glass absolute inset-x-0 bottom-full mb-2 max-h-[min(20.5rem,42dvh)] animate-pop overflow-y-auto rounded-xl p-1.5 shadow-float"
        >
          {options.map((option, index) => (
            <li
              key={option.kind === "everyone" ? "everyone" : option.member.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeOption}
              data-option={option.kind === "everyone" ? "everyone" : option.member.id}
              onMouseDown={(event) => {
                event.preventDefault();
                pick(option);
              }}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5",
                index === activeOption && "bg-fill-2",
              )}
            >
              {option.kind === "everyone" ? (
                <>
                  <span className="grid size-6 place-items-center rounded-full bg-fill-2 text-ink-2">
                    <Users aria-hidden className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-subhead font-medium">
                      {t("groups.picker.everyone")}
                    </span>
                    <span className="block truncate text-footnote text-ink-2">
                      {t("groups.picker.everyoneHint")}
                    </span>
                  </span>
                </>
              ) : (
                <span className="flex min-w-0 flex-1 items-center gap-3">
                  <BotFace botId={option.member.id} hue={option.member.hue} size={24} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-subhead font-medium text-accent">
                      {mentionWord(option.member, members)}
                    </span>
                    <MachineLabel machine={machines.get(option.member.id)} />
                    <MachineStatus machine={machines.get(option.member.id)} />
                  </span>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {noFiles ? (
        <p id={noFilesId} className="px-4 pb-2 text-caption text-ink-2">
          {t("groups.files.elsewhere")}
        </p>
      ) : null}
      {pickingTime ? <PickSendTime onClose={() => setPickingTime(false)} onPick={submit} /> : null}
      <PreparingMarks on={preparing} focus={() => field.current?.focus()} />
      <form
        inert={preparing}
        aria-busy={preparing || undefined}
        className={composerBox(layout, tall || picked.files.length > 0 || Boolean(quotes), working)}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {quotes}
        <PickedFiles files={picked.files} onRemove={picked.remove} />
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
        {stacked ? (
          <>
            {fieldBlock}
            <div className={composerRow("stacked")}>
              {attach}
              <span className="flex-1" />
              {stop ?? (
                <SendPill
                  id="group-send"
                  disabled={empty}
                  menu={later(SEND_MENU, <ChevronDown aria-hidden strokeWidth={2.25} />)}
                  {...(sendTo ? { way: sendTo } : {})}
                />
              )}
            </div>
          </>
        ) : (
          <div className={composerRow("pill")}>
            {attach}
            {fieldBlock}
            {stop ?? (
              <>
                {empty
                  ? null
                  : later(
                      composerTool("pill", "plain"),
                      <ChevronUp aria-hidden strokeWidth={2.25} />,
                    )}
                <SendDisc id="group-send" disabled={empty} label={sendTo ?? t("groups.send")} />
              </>
            )}
          </div>
        )}
      </form>
    </div>
  );
});
