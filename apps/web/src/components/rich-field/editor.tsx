import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import {
  Annotation,
  Compartment,
  EditorState,
  Facet,
  StateField,
  Transaction,
  type Extension,
  type Range,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  keymap,
  placeholder as emptyHint,
  WidgetType,
  type DecorationSet,
} from "@codemirror/view";
import { useTranslation } from "@novogent/i18n";
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";

import { marksOf, newLineAt, toggleSign, type Mark } from "./marks";
import { closedPaste, pastedMarkdown } from "./paste";
import type { RichFieldHandle, RichFieldProps, Start, Tint } from "./rich-field";

interface Words {
  done: string;
  open: string;
}
const NO_TINTS = (): Tint[] => [];
const tinting = Facet.define<(text: string) => Tint[], (text: string) => Tint[]>({
  combine: (all) => all[0] ?? NO_TINTS,
});
const wording = Facet.define<Words, Words>({ combine: (all) => all[0] ?? { done: "", open: "" } });

class Bullet extends WidgetType {
  override eq() {
    return true;
  }
  toDOM() {
    const sign = document.createElement("span");
    sign.className = "rf-sign";
    sign.textContent = "•";
    return sign;
  }
}

class Task extends WidgetType {
  readonly done: boolean;
  readonly at: number;
  readonly words: Words;
  constructor(done: boolean, at: number, words: Words) {
    super();
    this.done = done;
    this.at = at;
    this.words = words;
  }
  override eq(other: Task) {
    return other.done === this.done && other.at === this.at && other.words === this.words;
  }
  toDOM(view: EditorView) {
    const sign = document.createElement("span");
    sign.className = "rf-sign";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = this.done;
    box.tabIndex = -1;
    box.setAttribute("aria-label", this.done ? this.words.done : this.words.open);
    // The caret stays where the person writes.
    box.addEventListener("mousedown", (event) => event.preventDefault());
    box.addEventListener("click", (event) => {
      event.preventDefault();
      const insert = this.done ? " " : "x";
      view.dispatch({ changes: { from: this.at, to: this.at + 1, insert }, userEvent: "input" });
    });
    sign.append(box);
    return sign;
  }
  override ignoreEvent() {
    return true;
  }
}

class Table extends WidgetType {
  readonly rows: string[][];
  readonly key: string;
  constructor(rows: string[][]) {
    super();
    this.rows = rows;
    this.key = JSON.stringify(rows);
  }
  override eq(other: Table) {
    return other.key === this.key;
  }
  toDOM() {
    const frame = document.createElement("div");
    frame.className = "rf-table";
    const table = document.createElement("table");
    for (const [index, cells] of this.rows.entries()) {
      const row = table.insertRow();
      for (const words of cells) {
        const cell = document.createElement(index === 0 ? "th" : "td");
        cell.textContent = words;
        row.append(cell);
      }
    }
    frame.append(table);
    return frame;
  }
  override ignoreEvent() {
    return false;
  }
}

const bullet = new Bullet();
const hidden = Decoration.replace({});

function decorationOf(mark: Mark, words: Words): Range<Decoration> {
  switch (mark.kind) {
    case "hide":
      return hidden.range(mark.from, mark.to);
    case "text":
      return Decoration.mark({ class: `rf-${mark.look}` }).range(mark.from, mark.to);
    case "line":
      return Decoration.line({
        class: `${mark.look ? `rf-${mark.look}` : ""}${mark.quotes ? " rf-quote" : ""}`,
        attributes: { style: `--rf-depth:${mark.depth};--rf-quotes:${mark.quotes}` },
      }).range(mark.from);
    case "bullet":
      return Decoration.replace({ widget: bullet }).range(mark.from, mark.to);
    case "number":
      return Decoration.mark({ class: "rf-sign rf-number" }).range(mark.from, mark.to);
    case "task":
      return Decoration.replace({ widget: new Task(mark.done, mark.at, words) }).range(
        mark.from,
        mark.to,
      );
    case "table":
      return Decoration.replace({ widget: new Table(mark.rows), block: true }).range(
        mark.from,
        mark.to,
      );
  }
}

interface Drawn {
  all: DecorationSet;
  /** What the caret steps over in one move. */
  whole: DecorationSet;
}

function draw(state: EditorState): Drawn {
  const text = state.doc.toString();
  const { main } = state.selection;
  const marks = marksOf(text, main.empty ? main.head : null);
  const words = state.facet(wording);
  const all: Range<Decoration>[] = [];
  const whole: Range<Decoration>[] = [];
  for (const mark of marks) {
    const range = decorationOf(mark, words);
    if (range.to > range.from || mark.kind === "line") all.push(range);
    if (mark.kind === "hide" || mark.kind === "bullet" || mark.kind === "task") whole.push(range);
  }
  for (const { start, end, hue } of state.facet(tinting)(text))
    all.push(
      Decoration.mark({
        class: hue === undefined ? "font-medium" : "mention font-medium",
        ...(hue === undefined ? {} : { attributes: { style: `--ng-mention-hue:${hue}` } }),
      }).range(start, end),
    );
  return { all: Decoration.set(all, true), whole: Decoration.set(whole, true) };
}

// A field, because a table takes the place of whole lines, which a view plugin may not do.
const drawing = StateField.define<Drawn>({
  create: draw,
  update: (drawn, change) =>
    change.docChanged || change.selection || change.reconfigured ? draw(change.state) : drawn,
  provide: (field) => [
    EditorView.decorations.from(field, (drawn) => drawn.all),
    EditorView.atomicRanges.of((view) => view.state.field(field).whole),
  ],
});

const sign = (mark: "**" | "*") => (view: EditorView) => {
  const { from, to } = view.state.selection.main;
  const edit = toggleSign(view.state.doc.toString(), from, to, mark);
  view.dispatch({
    changes: { from: edit.from, to: edit.to, insert: edit.insert },
    selection: { anchor: edit.select[0], head: edit.select[1] },
    userEvent: "input",
  });
  return true;
};

const newLine = (view: EditorView) => {
  const { from, to } = view.state.selection.main;
  const edit =
    from === to
      ? newLineAt(view.state.doc.toString(), from)
      : { from, to, insert: view.state.lineBreak };
  view.dispatch({
    changes: edit,
    selection: { anchor: edit.from + edit.insert.length },
    scrollIntoView: true,
    userEvent: "input",
  });
  return true;
};

/** Marks a text that came from the page rather than from the person's keys. */
const given = Annotation.define<true>();

/** The message box with its Markdown drawn (`RichField`). */
const Editor = forwardRef<RichFieldHandle, RichFieldProps & { start: Start }>(
  function Editor(props, handle) {
    const { id, label, value, placeholder, list, tints, className, start, onFocus, onBlur } = props;
    const { t } = useTranslation();
    const host = useRef<HTMLDivElement>(null);
    const view = useRef<EditorView | null>(null);
    const now = useRef(props);
    now.current = props;
    /** Texts told to the page and not yet seen back in `value`: an older one must not undo typing. */
    const told = useRef<string[]>([]);
    const parts = useRef({ attributes: new Compartment(), look: new Compartment() }).current;

    const done = t("chat.task.done");
    const open = t("chat.task.open");
    const listId = list?.id;
    const active = list?.active;
    const attributes = (): Extension =>
      EditorView.contentAttributes.of({
        id,
        "data-draft-kept": "",
        "aria-label": label,
        enterkeyhint: "send",
        spellcheck: "true",
        autocorrect: "on",
        autocapitalize: "sentences",
        dir: "auto",
        ...(listId && active
          ? {
              // A text box, because a combobox may hold neither several lines nor a hint in ARIA.
              "aria-haspopup": "listbox",
              "aria-controls": listId,
              "aria-activedescendant": active,
              "aria-autocomplete": "list",
            }
          : {}),
      });
    const look = (): Extension => [
      emptyHint(placeholder),
      wording.of({ done, open }),
      tints ? tinting.of(tints) : [],
    ];

    useLayoutEffect(() => {
      if (!host.current) return;
      let tall: boolean | null = null;
      const made = new EditorView({
        parent: host.current,
        state: EditorState.create({
          doc: now.current.value,
          selection: { anchor: Math.min(start.caret, now.current.value.length) },
          extensions: [
            history(),
            keymap.of([
              { key: "Enter", run: newLine, shift: newLine },
              { key: "Mod-b", run: sign("**") },
              { key: "Mod-i", run: sign("*") },
              ...historyKeymap,
              ...defaultKeymap,
            ]),
            EditorView.lineWrapping,
            drawing,
            parts.attributes.of(attributes()),
            parts.look.of(look()),
            EditorView.domEventHandlers({
              paste: (event, editor) => {
                const data = event.clipboardData;
                if (!data) return false;
                const plain = data.getData("text/plain");
                if (now.current.onPaste({ files: [...data.files], text: plain })) return true;
                const text = closedPaste(pastedMarkdown(plain, data.getData("text/html")));
                if (!text) return false;
                editor.dispatch(editor.state.replaceSelection(text), {
                  userEvent: "input.paste",
                  scrollIntoView: true,
                });
                return true;
              },
            }),
            EditorView.updateListener.of((update) => {
              const caret = update.state.selection.main.head;
              const byPage = update.transactions.some((each) => each.annotation(given));
              if (update.docChanged && !byPage) {
                const text = update.state.doc.toString();
                told.current.push(text);
                // At once: an Enter right after the last key sends the text the page holds.
                flushSync(() => now.current.onChange(text, caret));
              } else if (update.selectionSet) now.current.onCaret?.(caret);
              if (update.docChanged || update.geometryChanged) {
                const next = update.view.contentHeight > 26;
                if (next !== tall) now.current.onTall((tall = next));
              }
            }),
          ],
        }),
      });
      view.current = made;
      if (start.focused) made.focus();
      return () => {
        start.focused = made.hasFocus;
        start.caret = made.state.selection.main.head;
        view.current = null;
        made.destroy();
      };
      // The view lives as long as the field; what changes reaches it through the effects below.
    }, [start, parts]);

    useLayoutEffect(() => {
      view.current?.dispatch({ effects: parts.attributes.reconfigure(attributes()) });
    }, [id, label, listId, active, parts]);
    useLayoutEffect(() => {
      view.current?.dispatch({ effects: parts.look.reconfigure(look()) });
    }, [placeholder, tints, done, open, parts]);

    useLayoutEffect(() => {
      const seen = told.current.lastIndexOf(value);
      if (seen !== -1) {
        told.current.splice(0, seen + 1);
        return;
      }
      const editor = view.current;
      if (!editor) return;
      told.current = [];
      const text = editor.state.toText(value);
      if (text.eq(editor.state.doc)) return;
      editor.dispatch({
        changes: { from: 0, to: editor.state.doc.length, insert: text },
        selection: { anchor: text.length },
        scrollIntoView: true,
        annotations: [given.of(true), Transaction.addToHistory.of(false)],
      });
    }, [value]);

    useImperativeHandle(handle, () => ({
      focus: (at) => {
        const editor = view.current;
        if (!editor) return;
        editor.focus();
        if (at !== undefined)
          editor.dispatch({
            selection: { anchor: Math.min(at, editor.state.doc.length) },
            scrollIntoView: true,
          });
      },
    }));

    return (
      <div
        ref={host}
        className={className}
        data-rich-field=""
        onKeyDownCapture={props.onKeyDown}
        onFocus={onFocus}
        onBlur={onBlur}
      />
    );
  },
);

export default Editor;
