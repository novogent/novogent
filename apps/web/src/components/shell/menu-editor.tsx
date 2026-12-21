import {
  MENU_GROUPS_MAX,
  MENU_GROUP_TITLE_MAX,
  menuLayoutSchema,
  type MenuLayout,
  type MenuState,
} from "@novogent/api/schemas/menu";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";
import {
  ChevronDown,
  ChevronUp,
  FolderPlus,
  FolderX,
  GripVertical,
  MessagesSquare,
  Minus,
  Plus,
  RotateCcw,
  Undo2,
} from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ListGroup, Tile } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";
import { DragArea, useDragItem, useDropPlace, useSortItem, type Drop } from "@/lib/drag";

import { useRailEntry } from "./rail-entry";
import { useMenuChanges, useRailMenu } from "./use-rail-menu";

type Choice = { id: string; title: string; icon: ReactNode };
type Group = MenuLayout[number] & { key: number };
type MovePage = (id: string, group: number | null, position?: number) => void;

/** The phone can open the editor without opening the drawer, so the catalog may still be loading. */
export function MenuEditor({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { entries, state, loading, retry } = useRailMenu();
  const { label, icon } = useRailEntry();
  if (!state)
    return (
      <Sheet open width="wide" title={t("menuEditor.title")} onOpenChange={onClose}>
        {loading ? (
          <ListSkeleton />
        ) : (
          <LoadError message={t("menuEditor.unavailable")} onRetry={retry} />
        )}
      </Sheet>
    );
  return (
    <MenuDraft
      initial={state}
      choices={entries.map((entry) => ({
        id: entry.id,
        title: label(entry),
        icon: icon(entry, "size-4.5"),
      }))}
      onClose={onClose}
    />
  );
}

/** Freeze the revision with the draft so a Bot or another device cannot be overwritten. */
function MenuDraft({
  initial,
  choices,
  onClose,
}: {
  initial: MenuState;
  choices: readonly Choice[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [{ revision, canUndo }] = useState(initial);
  const { onSave, onUndo, busy } = useMenuChanges(revision, onClose);
  const [groups, setGroups] = useState<Group[]>(() => {
    const available = new Set(choices.map(({ id }) => id));
    return initial.layout.map((group, key) => ({
      ...group,
      key,
      items: group.items.filter((id) => available.has(id)),
    }));
  });
  const nextKey = useRef(groups.length);
  const [notice, setNotice] = useState("");
  const [invalid, setInvalid] = useState<number | null>(null);
  const formId = useId();
  const form = useRef<HTMLFormElement>(null);
  const focus = useRef<string | null>(null);
  const byId = new Map(choices.map((choice) => [choice.id, choice]));
  const shown = new Set(groups.flatMap((group) => group.items));
  const more = choices.filter((choice) => !shown.has(choice.id));

  // Crossing a group boundary mounts a new row. Keep the keyboard on the same action if possible.
  useLayoutEffect(() => {
    if (!focus.current) return;
    const target = form.current?.querySelector<HTMLElement>(focus.current);
    if (target?.matches(":disabled")) {
      target.closest("li")?.querySelector<HTMLElement>("button:enabled")?.focus();
    } else target?.focus();
    focus.current = null;
  });

  function change(next: Group[]) {
    setInvalid(null);
    setGroups(next);
  }

  function addGroup() {
    focus.current = `[data-menu-group="${groups.length}"] input`;
    change([...groups, { title: "", items: [], key: nextKey.current++ }]);
  }

  function removeGroup(index: number) {
    const removed = groups[index];
    if (!removed || index === 0) return;
    const next = groups.filter((_, i) => i !== index);
    next[0] = { ...next[0], items: [...next[0].items, ...removed.items] };
    focus.current = '[data-action="menu-add-group"]';
    setNotice(t("menuEditor.ungrouped", { name: removed.title || t("menuEditor.untitled") }));
    change(next);
  }

  function moveGroup(from: number, to: number) {
    if (busy || from === to || from < 1 || to < 1 || !groups[from] || !groups[to]) return;
    const next = [...groups];
    const [group] = next.splice(from, 1);
    next.splice(to, 0, group);
    if (document.activeElement?.matches("button:focus-visible")) {
      const action = to > from ? "menu-group-down" : "menu-group-up";
      focus.current = `[data-menu-group="${to}"] [data-action="${action}"]`;
    }
    setNotice(
      t("menuEditor.movedGroup", { name: group.title || t("menuEditor.untitled"), position: to }),
    );
    change(next);
  }

  const movePage: MovePage = (id, index, position) => {
    const page = byId.get(id);
    if (busy || !page || (index !== null && !groups[index])) return;
    const next = groups.map((group) => ({
      ...group,
      items: group.items.filter((item) => item !== id),
    }));
    const target = index === null ? null : next[index];
    if (target) {
      const at = position ?? target.items.length;
      target.items.splice(at, 0, id);
      setNotice(
        t("menuEditor.placed", {
          name: page.title,
          group: target.title ?? t("menuEditor.main"),
          position: at + 1,
        }),
      );
    } else {
      setNotice(t("menuEditor.hidden", { name: page.title }));
    }
    const active = document.activeElement;
    if (active instanceof HTMLButtonElement && active.matches(":focus-visible")) {
      const row = `[data-menu-item="${CSS.escape(id)}"]`;
      const action = active.dataset.action;
      const nextAction = target ? (action === "menu-show" ? "menu-hide" : action) : "menu-show";
      focus.current = `${row} [data-action="${nextAction}"]`;
    }
    change(next);
  };

  function drop({ id, type, sorted, target }: Drop) {
    if (type === "group" && sorted) moveGroup(sorted.from, sorted.to);
    if (type !== "page" || !target) return;
    if (target.id === "more") {
      if (shown.has(id)) movePage(id, null);
      return;
    }
    const [group, position] = target.id.split(":").map(Number);
    movePage(id, group, position);
  }

  function save() {
    const result = menuLayoutSchema.safeParse(groups.map(({ title, items }) => ({ title, items })));
    if (result.success) return onSave(result.data);
    const [index, field] = result.error.issues[0]?.path ?? [];
    if (typeof index === "number" && index > 0 && field === "title") {
      setInvalid(index);
      form.current?.querySelector<HTMLInputElement>(`[data-menu-group="${index}"] input`)?.focus();
    } else setInvalid(0);
  }

  return (
    <Sheet
      open
      width="wide"
      title={t("menuEditor.title")}
      description={t("menuEditor.hint")}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      footer={
        <>
          {invalid === 0 ? (
            <p role="alert" className="mb-2 text-footnote text-danger">
              {t("menuEditor.invalid")}
            </p>
          ) : null}
          <Button
            data-action="menu-save"
            variant="primary"
            size="lg"
            type="submit"
            form={formId}
            busy={busy}
          >
            {t("menuEditor.save")}
          </Button>
        </>
      }
    >
      <form
        data-menu-editor
        id={formId}
        ref={form}
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) save();
        }}
        noValidate
      >
        <p role="status" className="sr-only">
          {notice}
        </p>
        <fieldset
          disabled={busy}
          className="-mx-4 -mb-6 min-w-0 space-y-4 bg-bg px-4 py-4 min-[900px]:-mx-7 min-[900px]:px-7"
        >
          <DragArea onDrop={drop}>
            {groups.map((group, index) => (
              <MenuGroup
                key={group.key}
                group={group}
                index={index}
                last={index === groups.length - 1}
                choices={byId}
                invalid={invalid === index && index > 0}
                rename={(title) => change(groups.with(index, { ...group, title }))}
                remove={() => removeGroup(index)}
                moveGroup={moveGroup}
                movePage={movePage}
              />
            ))}
            {groups.length < MENU_GROUPS_MAX ? (
              <Button
                data-action="menu-add-group"
                variant="secondary"
                icon={<FolderPlus aria-hidden />}
                onClick={addGroup}
              >
                {t("menuEditor.addGroup")}
              </Button>
            ) : (
              <p className="text-footnote text-ink-2">
                {t("menuEditor.limit", { max: MENU_GROUPS_MAX - 1 })}
              </p>
            )}
            <MorePages choices={more} movePage={movePage} />
          </DragArea>
          <div className="flex flex-wrap justify-between gap-1">
            <Button
              data-action="menu-reset"
              variant="quiet"
              icon={<RotateCcw aria-hidden />}
              onClick={() => onSave(null)}
            >
              {t("menuEditor.reset")}
            </Button>
            {canUndo ? (
              <Button
                data-action="menu-undo"
                variant="quiet"
                icon={<Undo2 aria-hidden />}
                onClick={onUndo}
              >
                {t("menuEditor.undo")}
              </Button>
            ) : null}
          </div>
        </fieldset>
      </form>
    </Sheet>
  );
}

function Arrows({
  name,
  up,
  down,
  group,
}: {
  name: string;
  up?: () => void;
  down?: () => void;
  group?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <>
      <IconButton
        data-action={group ? "menu-group-up" : "menu-up"}
        label={t("menuEditor.up", { name })}
        disabled={!up}
        onClick={up}
      >
        <ChevronUp aria-hidden />
      </IconButton>
      <IconButton
        data-action={group ? "menu-group-down" : "menu-down"}
        label={t("menuEditor.down", { name })}
        disabled={!down}
        onClick={down}
      >
        <ChevronDown aria-hidden />
      </IconButton>
    </>
  );
}

function MenuGroup({
  group,
  index,
  last,
  choices,
  invalid,
  rename,
  remove,
  moveGroup,
  movePage,
}: {
  group: Group;
  index: number;
  last: boolean;
  choices: ReadonlyMap<string, Choice>;
  invalid: boolean;
  rename: (name: string) => void;
  remove: () => void;
  moveGroup: (from: number, to: number) => void;
  movePage: MovePage;
}) {
  const { t } = useTranslation();
  const primary = index === 0;
  const sort = useSortItem<HTMLDivElement>({
    id: `group:${group.key}`,
    index,
    type: "group",
    accept: primary ? [] : ["group"],
    fixed: primary,
  });
  const drop = useDropPlace({ id: String(index), accept: (item) => item.type === "page" });
  const name = group.title?.trim() || t("menuEditor.untitled");
  const error = useId();
  const options = primary
    ? []
    : [...choices.values()]
        .filter((page) => !group.items.includes(page.id))
        .map(({ id, title, icon }) => ({ value: id, label: title, lead: icon }));

  return (
    <div
      ref={sort.ref}
      data-menu-group={index}
      className={cn("rounded-3xl", sort.isDragging && "shadow-float")}
    >
      <ListGroup title={primary ? t("menuEditor.main") : undefined}>
        <li
          ref={drop.ref}
          className={cn(
            "px-2 py-1",
            drop.over && "bg-accent-soft ring-2 ring-focus-ring ring-inset",
          )}
        >
          {primary ? (
            <span className="flex min-h-11 items-center gap-3 px-1 text-subhead text-ink-2">
              <Tile>
                <MessagesSquare aria-hidden />
              </Tile>
              {t("shell.rail.chats")}
            </span>
          ) : (
            <div className="flex flex-wrap items-center justify-end">
              <span
                ref={sort.handleRef}
                onClickCapture={sort.onClickCapture}
                className="grid size-11 shrink-0 cursor-grab place-items-center text-ink-2"
              >
                <GripVertical aria-hidden className="size-4.5" />
              </span>
              <label className="min-w-28 flex-1">
                <span className="sr-only">{t("menuEditor.groupName")}</span>
                <Input
                  type="text"
                  name={`group-${group.key}`}
                  autoComplete="off"
                  aria-invalid={invalid || undefined}
                  aria-describedby={invalid ? error : undefined}
                  placeholder={t("menuEditor.groupPlaceholder")}
                  value={group.title ?? ""}
                  maxLength={MENU_GROUP_TITLE_MAX}
                  onChange={(event) => rename(event.target.value)}
                />
              </label>
              <span className="flex shrink-0">
                <Arrows
                  group
                  name={name}
                  up={index > 1 ? () => moveGroup(index, index - 1) : undefined}
                  down={last ? undefined : () => moveGroup(index, index + 1)}
                />
                <IconButton
                  data-action="menu-remove-group"
                  label={t("menuEditor.removeGroup", { name })}
                  onClick={remove}
                >
                  <FolderX aria-hidden />
                </IconButton>
              </span>
            </div>
          )}
          {invalid ? (
            <p id={error} role="alert" className="px-3 py-1 text-footnote text-danger">
              {t("menuEditor.titleError")}
            </p>
          ) : null}
        </li>
        {group.items.map((id, at) => {
          const item = choices.get(id);
          if (!item) return null;
          const firstItem = at === 0;
          const lastItem = at === group.items.length - 1;
          return (
            <PageRow
              key={id}
              item={item}
              slot={`${index}:${at}`}
              up={
                firstItem && primary
                  ? undefined
                  : () => (firstItem ? movePage(id, index - 1) : movePage(id, index, at - 1))
              }
              down={
                lastItem && last
                  ? undefined
                  : () => (lastItem ? movePage(id, index + 1, 0) : movePage(id, index, at + 1))
              }
              toggle={() => movePage(id, null)}
            />
          );
        })}
        {options.length > 0 ? (
          <li className="px-3 py-2 separator-t">
            <Select
              data-action="menu-add-page"
              options={options}
              aria-label={t("menuEditor.addTo", { name })}
              placeholder={t("menuEditor.addPage")}
              value={null}
              onValueChange={(id) => movePage(id, index)}
            />
          </li>
        ) : null}
      </ListGroup>
    </div>
  );
}

function MorePages({ choices, movePage }: { choices: Choice[]; movePage: MovePage }) {
  const { t } = useTranslation();
  const drop = useDropPlace({ id: "more", accept: (source) => source.type === "page" });
  return (
    <div ref={drop.ref} className={cn("rounded-3xl", drop.over && "ring-2 ring-focus-ring")}>
      <ListGroup title={t("shell.rail.more")}>
        {choices.length > 0 ? (
          choices.map((item) => (
            <PageRow key={item.id} item={item} toggle={() => movePage(item.id, 0)} />
          ))
        ) : (
          <li className="px-4 py-3 text-subhead text-ink-2">{t("menuEditor.allShown")}</li>
        )}
      </ListGroup>
    </div>
  );
}

function PageRow({
  item,
  slot,
  up,
  down,
  toggle,
}: {
  item: Choice;
  slot?: string;
  up?: () => void;
  down?: () => void;
  toggle: () => void;
}) {
  const { t } = useTranslation();
  const drag = useDragItem<HTMLSpanElement>({ id: item.id, type: "page" });
  const drop = useDropPlace({
    id: slot ?? `more:${item.id}`,
    accept: (source) => !!slot && source.type === "page",
  });
  return (
    <li
      ref={drop.ref}
      data-menu-item={item.id}
      className={cn(
        "flex min-h-13 flex-wrap items-center justify-end px-2 py-1 not-first:separator-t compact:min-h-11",
        drop.over && !drag.isDragging && "bg-accent-soft ring-2 ring-focus-ring ring-inset",
      )}
    >
      <span
        ref={drag.ref}
        onClickCapture={drag.onClickCapture}
        className={cn(
          "flex min-h-11 min-w-40 flex-1 cursor-grab items-center gap-2 rounded-xl text-subhead select-none compact:min-h-9",
          drag.isDragging && "bg-elevated shadow-float",
        )}
      >
        <GripVertical aria-hidden className="size-4 shrink-0 text-ink-3" />
        <Tile>{item.icon}</Tile>
        <span className="min-w-0 break-words">{item.title}</span>
      </span>
      <span className="flex shrink-0">
        {slot ? <Arrows name={item.title} up={up} down={down} /> : null}
        <IconButton
          data-action={slot ? "menu-hide" : "menu-show"}
          label={t(slot ? "menuEditor.hide" : "menuEditor.show", { name: item.title })}
          onClick={toggle}
        >
          {slot ? <Minus aria-hidden /> : <Plus aria-hidden />}
        </IconButton>
      </span>
    </li>
  );
}
