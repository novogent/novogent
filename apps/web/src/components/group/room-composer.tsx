import {
  GROUP_MAX_FILE_BYTES,
  GROUP_MAX_FILES,
  GROUP_MAX_FILES_BYTES,
} from "@novogent/api/schemas/group-limits";
import {
  activeMention,
  checkGroupFiles,
  fileSize,
  insertMention,
  LONG_PASTE_CHARS,
  mentionOptions,
  mentionRanges,
  mentionWord,
  pastedTextName,
  type GroupUpload,
  type MentionOption,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { Paperclip, Users } from "lucide-react";
import {
  forwardRef,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { PickedFiles, usePickedFiles } from "@/components/files/picked-files";
import { MachineLabel, MachineStatus, type MachineText } from "@/components/roster/machines";

import {
  composerBox,
  composerField,
  composerRow,
  composerTool,
  FIELD_LINE_PX,
  FIELD_LINES,
  FIELD_PAD_PX,
  SendDisc,
  SendPill,
  StopButton,
  type ComposerLayout,
} from "@/components/chat/composer-parts";

import type { MemberView } from "./members";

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
    /** The group works: the rim light runs and an empty field offers Stop. */
    working: boolean;
    /** "Send to <names>" when the message asks some members; absent when it asks everyone. */
    sendTo?: string;
    /** False when the message was not taken; its files then stay here. */
    onSubmit: (text: string, files: GroupUpload[]) => boolean;
    onStop: () => void;
  }
>(function RoomComposer(
  { layout, members, machines, draft, onDraft, working, sendTo, onSubmit, onStop },
  handle,
) {
  const { t, i18n } = useTranslation();
  const picked = usePickedFiles();
  const fileRef = useRef<HTMLInputElement>(null);
  const noFilesId = useId();
  const noFiles = members.some((member) => member.elsewhere);
  const field = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [closedAt, setClosedAt] = useState<number | null>(null);

  const mention = activeMention(draft, caret);
  const options = mention ? mentionOptions(mention.query, members) : [];
  const open = mention !== null && options.length > 0 && closedAt !== mention.start;
  const empty = draft.trim().length === 0 && picked.files.length === 0;
  const stacked = layout === "stacked";
  // Field and mirror share every box metric, so the tinted names sit exactly under the typed ones.
  const field_ = cn(
    composerField(layout),
    "overflow-y-auto whitespace-pre-wrap [scrollbar-gutter:stable]",
  );
  const [tall, setTall] = useState(false);

  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    const pad = FIELD_PAD_PX[layout];
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, FIELD_LINES * FIELD_LINE_PX + pad)}px`;
    setTall(el.scrollHeight > FIELD_LINE_PX + pad + 2);
    if (mirror.current) mirror.current.scrollTop = el.scrollTop;
  }, [draft, layout]);

  const place = (text: string, at: number) => {
    onDraft(text);
    requestAnimationFrame(() => {
      const el = field.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(at, at);
      setCaret(at);
    });
  };

  const addFiles = (files: readonly File[]) => {
    if (files.length === 0) return;
    if (noFiles) {
      toast.error(t("groups.files.elsewhere"));
      return;
    }
    const { accepted, refused } = checkGroupFiles(
      [...files],
      picked.files.map(({ file }) => file),
    );
    for (const { file, problem } of refused)
      toast.error(
        t(`groups.files.${problem}`, {
          name: file.name,
          count: GROUP_MAX_FILES,
          size: fileSize(
            problem === "tooMuch" ? GROUP_MAX_FILES_BYTES : GROUP_MAX_FILE_BYTES,
            i18n.language,
          ),
        }),
      );
    picked.add(accepted);
  };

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

  const submit = () => {
    if (empty) return;
    const files = picked.files.map(({ file, preview }) => ({
      file,
      ...(preview ? { preview } : {}),
    }));
    if (onSubmit(draft, files)) picked.take();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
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

  const tinted = (): ReactNode[] => {
    const ranges = mentionRanges(draft, members);
    const out: ReactNode[] = [];
    let at = 0;
    for (const range of ranges) {
      out.push(draft.slice(at, range.start));
      const word = draft.slice(range.start, range.end);
      out.push(
        range.member ? (
          <span
            key={range.start}
            className="mention font-medium"
            style={{ "--ng-mention-hue": range.member.hue } as CSSProperties}
          >
            {word}
          </span>
        ) : (
          <span key={range.start} className="font-medium">
            {word}
          </span>
        ),
      );
      at = range.end;
    }
    // A trailing space keeps a final empty line as tall as the field's.
    out.push(`${draft.slice(at)} `);
    return out;
  };

  const activeOption = open ? Math.min(active, options.length - 1) : -1;

  const fieldBlock = (
    <div className={cn("relative", !stacked && "min-w-0 flex-1")}>
      <div
        ref={mirror}
        aria-hidden
        className={cn(field_, "pointer-events-none absolute inset-0 text-ink")}
      >
        {tinted()}
      </div>
      <textarea
        id="group-composer"
        ref={field}
        rows={1}
        value={draft}
        onChange={(event) => {
          onDraft(event.target.value);
          setCaret(event.target.selectionStart);
          setClosedAt(null);
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onScroll={(event) => {
          if (mirror.current) mirror.current.scrollTop = event.currentTarget.scrollTop;
        }}
        onKeyDown={onKeyDown}
        onPaste={(event) => {
          const files = [...event.clipboardData.files];
          const text = event.clipboardData.getData("text/plain");
          if (files.length) {
            event.preventDefault();
            addFiles(files);
          } else if (text.length > LONG_PASTE_CHARS && !noFiles) {
            event.preventDefault();
            addFiles([new File([text], pastedTextName(new Date()), { type: "text/plain" })]);
          }
        }}
        onBlur={() => setClosedAt(mention?.start ?? null)}
        onFocus={() => setClosedAt(null)}
        placeholder={t("groups.placeholder")}
        enterKeyHint="send"
        role={open ? "combobox" : undefined}
        aria-expanded={open || undefined}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${activeOption}` : undefined}
        aria-autocomplete={open ? "list" : undefined}
        className={cn(
          field_,
          "relative max-h-[216px] bg-transparent text-transparent caret-ink outline-none placeholder:truncate placeholder:text-ink-3 selection:text-transparent",
        )}
      />
    </div>
  );
  const stop =
    working && empty ? (
      <StopButton id="group-stop" layout={layout} label={t("groups.stop")} onStop={onStop} />
    ) : null;

  const attach = (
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
      <form
        className={composerBox(layout, tall || picked.files.length > 0, working)}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label className="sr-only" htmlFor="group-composer">
          {t("groups.placeholder")}
        </label>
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
                <SendPill id="group-send" disabled={empty} {...(sendTo ? { way: sendTo } : {})} />
              )}
            </div>
          </>
        ) : (
          <div className={composerRow("pill")}>
            {attach}
            {fieldBlock}
            {stop ?? (
              <SendDisc id="group-send" disabled={empty} label={sendTo ?? t("groups.send")} />
            )}
          </div>
        )}
      </form>
    </div>
  );
});
