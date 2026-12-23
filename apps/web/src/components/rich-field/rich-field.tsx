import { cn } from "@novogent/ui/lib/utils";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type FocusEventHandler,
  type KeyboardEvent,
  type Ref,
} from "react";

import "./rich-field.css";

/** Lines the field grows to before it scrolls, at its 24 px line. */
const FIELD_LINES = 8;
const LINE_PX = 24;

/** Words in the field drawn in a colour of their own: a mention in its Bot's hue. */
export interface Tint {
  start: number;
  end: number;
  hue?: number;
}

export interface RichFieldHandle {
  /** Moves the caret to `at`, or leaves it where it was. */
  focus: (at?: number) => void;
}

export interface RichFieldProps {
  id: string;
  /** The field's name for a screen reader. */
  label: string;
  value: string;
  /** The text as Markdown, exactly as typed, and where the caret stands. */
  onChange: (value: string, caret: number) => void;
  onCaret?: (caret: number) => void;
  /** Hears every key before the field; a key it prevents does nothing in the field. */
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  /** Takes a paste of files or of a long text; false leaves it to the field. */
  onPaste: (data: { files: File[]; text: string }) => boolean;
  placeholder: string;
  /** The open list of choices the field drives, and the one the arrows are on. */
  list?: { id: string; active: string } | undefined;
  /** The words to tint; one function while the names stay the same. */
  tints?: ((text: string) => Tint[]) | undefined;
  /** Whether it stands taller than one line. */
  onTall: (tall: boolean) => void;
  onFocus?: FocusEventHandler;
  onBlur?: FocusEventHandler;
  className?: string;
}

type Editor = ComponentType<RichFieldProps & { start: Start; ref?: Ref<RichFieldHandle> }>;
/** What the plain field hands the editor that takes its place. */
export interface Start {
  focused: boolean;
  caret: number;
}

let loaded: Editor | null = null;
const load = () => import("./editor").then((module) => (loaded = module.default));

/**
 * The message box: Markdown drawn as it will read, as it is typed or pasted. The value stays the
 * text itself, so what is sent, kept as a draft and matched for commands and mentions is what the
 * person wrote. A plain field stands in until the editor's code is here, and hands over its caret.
 */
export const RichField = forwardRef<RichFieldHandle, RichFieldProps>(
  function RichField(props, ref) {
    const [Editor, setEditor] = useState<Editor | null>(() => loaded);
    const start = useRef<Start>({ focused: false, caret: 0 });
    const composing = useRef(false);
    const [settled, setSettled] = useState(0);

    useEffect(() => {
      if (Editor) return;
      let here = true;
      // Without the editor (offline before it was ever loaded) the plain field stays.
      load().then(
        (editor) => {
          // A word being composed would be lost with the field it is composed in.
          if (here && !composing.current) setEditor(() => editor);
        },
        () => undefined,
      );
      return () => {
        here = false;
      };
    }, [Editor, settled]);

    // Focus stays in the field, so the browser does not scroll the list to the choice by itself.
    const active = props.list?.active;
    useEffect(() => {
      if (active) document.getElementById(active)?.scrollIntoView({ block: "nearest" });
    }, [active]);

    if (Editor) return <Editor {...props} ref={ref} start={start.current} />;
    return (
      <PlainField
        {...props}
        ref={ref}
        start={start.current}
        onComposing={(on) => {
          composing.current = on;
          if (!on) setSettled((count) => count + 1);
        }}
      />
    );
  },
);

const PlainField = forwardRef<
  RichFieldHandle,
  RichFieldProps & { start: Start; onComposing: (on: boolean) => void }
>(function PlainField(
  {
    id,
    label,
    value,
    onChange,
    onCaret,
    onKeyDown,
    onPaste,
    placeholder,
    list,
    tints: _tints,
    onTall,
    onFocus,
    onBlur,
    className,
    start,
    onComposing,
  },
  handle,
) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(handle, () => ({
    focus: (at) => {
      ref.current?.focus();
      if (at !== undefined) ref.current?.setSelectionRange(at, at);
    },
  }));
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    const words = el.scrollHeight;
    el.style.height = `${Math.min(words, FIELD_LINES * LINE_PX)}px`;
    onTall(words > LINE_PX + 2);
  }, [value, onTall]);
  return (
    <div className={className}>
      <textarea
        ref={ref}
        id={id}
        data-draft-kept=""
        rows={1}
        value={value}
        aria-label={label}
        placeholder={placeholder}
        enterKeyHint="send"
        onChange={(event) => onChange(event.target.value, event.target.selectionStart)}
        onSelect={(event) => {
          start.caret = event.currentTarget.selectionStart;
          onCaret?.(start.caret);
        }}
        onKeyDown={onKeyDown}
        onCompositionStart={() => onComposing(true)}
        onCompositionEnd={() => onComposing(false)}
        onPaste={(event) => {
          const files = [...event.clipboardData.files];
          if (onPaste({ files, text: event.clipboardData.getData("text/plain") }))
            event.preventDefault();
        }}
        onFocus={(event) => {
          start.focused = true;
          onFocus?.(event);
        }}
        onBlur={(event) => {
          start.focused = false;
          onBlur?.(event);
        }}
        {...(list
          ? {
              // A text box, as in the editor.
              "aria-haspopup": "listbox" as const,
              "aria-controls": list.id,
              "aria-activedescendant": list.active,
              "aria-autocomplete": "list" as const,
            }
          : {})}
        className={cn(
          "block w-full resize-none bg-transparent p-0 leading-6 break-words outline-none",
          "placeholder:truncate placeholder:text-ink-3",
        )}
      />
    </div>
  );
});
