import {
  MENU_GROUPS_MAX,
  MENU_GROUP_TITLE_MAX,
  menuLayoutSchema,
  type MenuLayout,
  type MenuState,
} from "@novogent/api/schemas/menu";
import { knownMenu, menuStep, placeMenuGroup, placeMenuPage, type MenuSpot } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import {
  ChevronDown,
  ChevronUp,
  Ellipsis,
  FolderInput,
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

import {
  Menu,
  MenuContent,
  MenuGroup as MenuItems,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
} from "./menu";
import {
  FirstDrop,
  GroupDrops,
  MENU_LIFTED,
  MenuDrag,
  PageDrops,
  useGroupDrag,
  usePageDrag,
  usePagePlace,
} from "./menu-drag";
import { useRailEntry } from "./rail-entry";
import { keepFocusAfterMenu } from "./shell-context";
import { useMenuChanges, useRailMenu } from "@novogent/core/queries";

type Choice = { id: string; title: string; icon: ReactNode };
type Group = MenuLayout[number] & { key: number };
type MovePage = (id: string, spot: MenuSpot | null) => void;
/** A group's name as the menus of rows list it. */
type Named = { index: number; name: string };

/** The phone can open the editor without opening the drawer, so the catalog may still be loading. */
export function MenuEditor({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { entries, state, loading, retry } = useRailMenu();
  const { label, icon } = useRailEntry();
  if (!state)
    return (
      <Sheet open width="split" title={t("menuEditor.title")} onOpenChange={onClose}>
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
  const changes = useMenuChanges(onClose);
  const { busy } = changes;
  const [groups, setGroups] = useState<readonly Group[]>(() =>
    knownMenu(
      initial.layout.map((group, key) => ({ ...group, key })),
      new Set(choices.map(({ id }) => id)),
    ),
  );
  const nextKey = useRef(groups.length);
  const [notice, setNotice] = useState("");
  const [invalid, setInvalid] = useState<number | null>(null);
  const formId = useId();
  const form = useRef<HTMLFormElement>(null);
  const focus = useRef<string | null>(null);
  const byId = new Map(choices.map((choice) => [choice.id, choice]));
  const shown = new Set(groups.flatMap((group) => group.items));
  const more = choices.filter((choice) => !shown.has(choice.id));
  const named = groups.map(({ title }, index) => ({
    index,
    name: title === null ? t("menuEditor.main") : title.trim() || t("menuEditor.untitled"),
  }));
  const canAdd = groups.length < MENU_GROUPS_MAX;

  // A page that changes lists mounts a new row, so the focus follows it there by its address.
  useLayoutEffect(() => {
    if (!focus.current) return;
    form.current?.querySelector<HTMLElement>(focus.current)?.focus();
    focus.current = null;
  });

  function change(next: readonly Group[]) {
    setInvalid(null);
    setGroups(next);
  }

  function addGroup(page?: string) {
    if (busy || !canAdd) return;
    focus.current = `[data-menu-group="${groups.length}"] input`;
    const added = [...groups, { title: "", items: [], key: nextKey.current++ }];
    change(page ? placeMenuPage(added, page, { group: groups.length, before: null }) : added);
  }

  function removeGroup(index: number) {
    const [main, ...rest] = groups;
    const removed = groups[index];
    if (!main || !removed || index === 0) return;
    focus.current = '[data-action="menu-add-group"]';
    setNotice(t("menuEditor.ungrouped", { name: named[index]?.name }));
    change([
      { ...main, items: [...main.items, ...removed.items] },
      ...rest.filter((group) => group !== removed),
    ]);
  }

  function moveGroup(from: number, before: number) {
    const group = groups[from];
    const next = placeMenuGroup(groups, from, before);
    if (busy || !group || next === groups) return;
    setNotice(
      t("menuEditor.movedGroup", { name: named[from]?.name, position: next.indexOf(group) }),
    );
    change(next);
  }

  const movePage: MovePage = (id, spot) => {
    const page = byId.get(id);
    const next = placeMenuPage(groups, id, spot);
    if (busy || !page || next === groups) return;
    setNotice(
      spot
        ? t("menuEditor.placed", {
            name: page.title,
            group: named[spot.group]?.name,
            position: (next[spot.group]?.items.indexOf(id) ?? 0) + 1,
          })
        : t("menuEditor.hidden", { name: page.title }),
    );
    change(next);
  };

  /** Moves a page from a control of its row, which keeps the keyboard where the page goes. */
  const send = (id: string, spot: MenuSpot | null, action: string) => {
    if (document.activeElement?.matches(":focus-visible"))
      focus.current = `[data-menu-item="${CSS.escape(id)}"] [data-action="${action}"]`;
    movePage(id, spot);
  };

  const row = (item: Choice) => {
    const up = menuStep(groups, item.id, "up");
    const down = menuStep(groups, item.id, "down");
    const hidden = !shown.has(item.id);
    const go = (spot: MenuSpot) => {
      keepFocusAfterMenu();
      focus.current = `[data-menu-item="${CSS.escape(item.id)}"] [data-action="menu-options"]`;
      movePage(item.id, spot);
    };
    return {
      item,
      hidden,
      groups: named.filter(({ index }) => !groups[index]?.items.includes(item.id)),
      up: up && (() => go(up)),
      down: down && (() => go(down)),
      moveTo: (group: number) => go({ group, before: null }),
      toggle: () =>
        hidden
          ? send(item.id, { group: 0, before: null }, "menu-hide")
          : send(item.id, null, "menu-show"),
    };
  };

  function save() {
    const result = menuLayoutSchema.safeParse(groups.map(({ title, items }) => ({ title, items })));
    if (result.success) return changes.save(revision, result.data);
    const [index, field] = result.error.issues[0]?.path ?? [];
    if (typeof index === "number" && index > 0 && field === "title") {
      setInvalid(index);
      form.current?.querySelector<HTMLInputElement>(`[data-menu-group="${index}"] input`)?.focus();
    } else setInvalid(0);
  }

  return (
    <Sheet
      open
      width="split"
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
          <div className="flex flex-wrap items-center gap-1">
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
            <span className="flex-1" />
            {canUndo ? (
              <Button
                data-action="menu-undo"
                variant="quiet"
                disabled={busy}
                icon={<Undo2 aria-hidden />}
                onClick={() => changes.undo(revision)}
              >
                {t("menuEditor.undo")}
              </Button>
            ) : null}
            <Button
              data-action="menu-reset"
              variant="quiet"
              disabled={busy}
              icon={<RotateCcw aria-hidden />}
              onClick={() => changes.save(revision, null)}
            >
              {t("menuEditor.reset")}
            </Button>
          </div>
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
          className="-mx-4 -mb-6 min-w-0 bg-bg px-4 py-4 min-[900px]:-mx-7 min-[900px]:px-7"
        >
          <MenuDrag
            onMove={(moved, place) => {
              if ("group" in moved) {
                if (place.kind === "group") moveGroup(moved.group, place.before);
              } else if (place.kind === "new") addGroup(moved.page);
              else if (place.kind === "page") movePage(moved.page, place);
              else if (place.kind === "more") movePage(moved.page, null);
            }}
          >
            <div className="grid grid-cols-1 items-start gap-5 min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
              <div className="min-w-0 space-y-3">
                {groups.map((group, index) => (
                  <MenuGroup
                    key={group.key}
                    group={group}
                    index={index}
                    name={named[index]?.name ?? ""}
                    invalid={invalid === index && index > 0}
                    rename={(title) =>
                      change(groups.map((each) => (each === group ? { ...group, title } : each)))
                    }
                    remove={() => removeGroup(index)}
                    up={index > 1 ? () => moveGroup(index, index - 1) : null}
                    down={
                      index > 0 && index < groups.length - 1
                        ? () => moveGroup(index, index + 2)
                        : null
                    }
                  >
                    {group.items.map((id, at) => {
                      const item = byId.get(id);
                      return item ? (
                        <PageRow key={id} {...row(item)}>
                          <PageDrops id={id} group={index} next={group.items[at + 1] ?? null} />
                        </PageRow>
                      ) : null;
                    })}
                  </MenuGroup>
                ))}
                {canAdd ? (
                  <NewGroup onAdd={() => addGroup()} />
                ) : (
                  <p className="px-1 text-footnote text-ink-2">
                    {t("menuEditor.limit", { max: MENU_GROUPS_MAX - 1 })}
                  </p>
                )}
              </div>
              <MorePages takes={(id) => shown.has(id)}>
                {more.map((item) => (
                  <PageRow key={item.id} {...row(item)} />
                ))}
              </MorePages>
            </div>
          </MenuDrag>
        </fieldset>
      </form>
    </Sheet>
  );
}

function MenuGroup({
  group,
  index,
  name,
  invalid,
  rename,
  remove,
  up,
  down,
  children,
}: {
  group: Group;
  index: number;
  name: string;
  invalid: boolean;
  rename: (name: string) => void;
  remove: () => void;
  up: (() => void) | null;
  down: (() => void) | null;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const primary = index === 0;
  const drag = useGroupDrag<HTMLDivElement>(index, { disabled: primary, grip: true });
  const error = useId();
  const first = group.items[0] ?? null;

  return (
    <div data-menu-group={index} className="relative">
      <ListGroup title={primary ? name : undefined}>
        <li className="relative px-2 py-1">
          {primary ? (
            <span className="flex min-h-11 items-center gap-2 ps-6 text-subhead text-ink-2">
              <Tile>
                <MessagesSquare aria-hidden />
              </Tile>
              {t("shell.rail.chats")}
            </span>
          ) : (
            <div
              ref={drag.ref}
              className={cn(
                "flex items-center gap-1 rounded-2xl",
                drag.isDragging && [MENU_LIFTED, "pe-2"],
              )}
            >
              <span
                ref={drag.gripRef}
                data-menu-grip
                onClickCapture={drag.onClickCapture}
                className="grid h-11 w-6 shrink-0 cursor-grab touch-manipulation place-items-center text-ink-3 select-none"
              >
                <GripVertical aria-hidden className="size-4" />
              </span>
              <label className="min-w-0 flex-1">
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
              <Options name={name} action="menu-group-options">
                <Steps up={up} down={down} />
                <MenuSeparator />
                <MenuItem
                  data-action="menu-remove-group"
                  icon={<FolderX aria-hidden />}
                  onClick={() => {
                    keepFocusAfterMenu();
                    remove();
                  }}
                >
                  {t("menuEditor.removeGroup")}
                </MenuItem>
              </Options>
            </div>
          )}
          {invalid ? (
            <p id={error} role="alert" className="px-3 py-1 text-footnote text-danger">
              {t("menuEditor.titleError")}
            </p>
          ) : null}
          <FirstDrop id={`head:${group.key}`} group={index} before={first} />
        </li>
        {first === null ? (
          <li className="relative px-4 py-3 text-subhead text-ink-2 separator-t">
            {t("menuEditor.empty")}
            <FirstDrop id={`empty:${group.key}`} group={index} before={null} />
          </li>
        ) : (
          children
        )}
      </ListGroup>
      <GroupDrops index={index} />
    </div>
  );
}

/** Adds an empty group on a press, or one that starts with the page dropped on it. */
function NewGroup({ onAdd }: { onAdd: () => void }) {
  const { t } = useTranslation();
  const { ref, over } = usePagePlace("new");
  return (
    <button
      ref={ref}
      type="button"
      data-action="menu-add-group"
      onClick={onAdd}
      className={cn(
        "pressable flex min-h-14 w-full items-center gap-3 rounded-3xl border border-dashed border-line-strong px-4 py-2 text-start transition-colors hover:bg-fill-2",
        over && "border-solid border-focus-ring bg-accent-soft",
      )}
    >
      <FolderPlus aria-hidden className="size-4.5 shrink-0 text-ink-2" />
      <span className="min-w-0">
        <span className="block text-subhead">{t("menuEditor.addGroup")}</span>
        <span className="block text-footnote text-ink-2">{t("menuEditor.addGroupHint")}</span>
      </span>
    </button>
  );
}

/** The pages off the menu, beside it from 900 px; a page dropped here leaves the menu. */
function MorePages({ takes, children }: { takes: (id: string) => boolean; children: ReactNode[] }) {
  const { t } = useTranslation();
  const { ref, over } = usePagePlace("more", takes);
  return (
    <div
      ref={ref}
      data-menu-more
      className={cn(
        "min-w-0 rounded-3xl min-[900px]:sticky min-[900px]:top-4",
        over && "ring-2 ring-focus-ring ring-offset-4 ring-offset-bg",
      )}
    >
      <ListGroup title={t("shell.rail.more")}>
        {children.length > 0 ? (
          children
        ) : (
          <li className="px-4 py-3 text-subhead text-ink-2">{t("menuEditor.allShown")}</li>
        )}
      </ListGroup>
    </div>
  );
}

/** A page: dragged by its words, and moved by its own menu without a drag. */
function PageRow({
  item,
  hidden,
  groups,
  up,
  down,
  moveTo,
  toggle,
  children,
}: {
  item: Choice;
  hidden: boolean;
  /** The groups it can move to. */
  groups: Named[];
  up: (() => void) | null;
  down: (() => void) | null;
  moveTo: (group: number) => void;
  toggle: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const drag = usePageDrag<HTMLSpanElement>(item.id);
  return (
    <li
      data-menu-item={item.id}
      className="relative flex min-h-13 items-center gap-1 px-2 py-1 not-first:separator-t compact:min-h-11"
    >
      <span
        ref={drag.ref}
        onClickCapture={drag.onClickCapture}
        className={cn(
          "flex min-h-11 min-w-0 flex-1 cursor-grab items-center gap-2 rounded-2xl text-subhead select-none [-webkit-touch-callout:none] compact:min-h-9",
          drag.isDragging && MENU_LIFTED,
        )}
      >
        <span className="grid w-4 shrink-0 place-items-center text-ink-3">
          <GripVertical aria-hidden className="size-4" />
        </span>
        <Tile>{item.icon}</Tile>
        <span className="min-w-0 break-words">{item.title}</span>
      </span>
      <span className="flex shrink-0">
        <IconButton
          data-action={hidden ? "menu-show" : "menu-hide"}
          label={t(hidden ? "menuEditor.show" : "menuEditor.hide", { name: item.title })}
          onClick={toggle}
        >
          {hidden ? <Plus aria-hidden /> : <Minus aria-hidden />}
        </IconButton>
        <Options name={item.title} action="menu-options">
          {hidden ? null : <Steps up={up} down={down} />}
          {groups.length > 0 ? (
            <>
              {hidden ? null : <MenuSeparator />}
              <MenuItems>
                <MenuLabel>{t("menuEditor.moveTo")}</MenuLabel>
                {groups.map(({ index, name }) => (
                  <MenuItem
                    key={index}
                    data-action={`menu-to-${index}`}
                    icon={<FolderInput aria-hidden />}
                    onClick={() => moveTo(index)}
                  >
                    {name}
                  </MenuItem>
                ))}
              </MenuItems>
            </>
          ) : null}
        </Options>
      </span>
      {children}
    </li>
  );
}

function Options({
  name,
  action,
  children,
}: {
  name: string;
  action: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Menu>
      <MenuTrigger
        render={
          <IconButton data-action={action} label={t("menuEditor.options", { name })}>
            <Ellipsis aria-hidden />
          </IconButton>
        }
      />
      <MenuContent align="end">{children}</MenuContent>
    </Menu>
  );
}

function Steps({ up, down }: { up: (() => void) | null; down: (() => void) | null }) {
  const { t } = useTranslation();
  return (
    <>
      <MenuItem
        data-action="menu-up"
        disabled={!up}
        icon={<ChevronUp aria-hidden />}
        onClick={() => up?.()}
      >
        {t("menuEditor.up")}
      </MenuItem>
      <MenuItem
        data-action="menu-down"
        disabled={!down}
        icon={<ChevronDown aria-hidden />}
        onClick={() => down?.()}
      >
        {t("menuEditor.down")}
      </MenuItem>
    </>
  );
}
