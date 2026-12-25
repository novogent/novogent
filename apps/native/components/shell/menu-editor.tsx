import {
  MENU_GROUP_TITLE_MAX,
  MENU_GROUPS_MAX,
  type MenuPage,
  type MenuState,
} from "@novogent/api/schemas/menu";
import type { MenuSpot, RailEntry } from "@novogent/core";
import {
  type MenuChoice,
  type MenuDraftGroup,
  useMenuDraft,
  useRailMenu,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Icon } from "@novogent/ui-native/components/icon";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Menu, type MenuAction } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import {
  ChevronDown,
  ChevronUp,
  Ellipsis,
  FolderInput,
  FolderPlus,
  FolderX,
  MessagesSquare,
  Minus,
  PanelTop,
  Plus,
  RotateCcw,
  Undo2,
} from "lucide-react-native";
import { type ReactNode, useEffect, useState } from "react";
import { AccessibilityInfo, View } from "react-native";

import { AppIcon } from "@/components/app-icon";

import { MENU_LACKS, PAGE_ICONS } from "./page-icons";

type Choice = MenuChoice & { icon: ReactNode };

const iconOf = (entry: RailEntry): ReactNode =>
  entry.kind === "app" ? (
    <AppIcon mask={entry.app.iconMask} size={18} color="--color-ink" />
  ) : (
    <Icon icon={entry.kind === "page" ? PAGE_ICONS[entry.id as MenuPage] : PanelTop} size={18} />
  );

/** Where the person arranges the menu: its groups, the pages in each, and those left out. */
export function MenuEditor({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const { entries, state, loading, retry } = useRailMenu(MENU_LACKS);
  const leave = () => setOpen(false);
  if (!state)
    return (
      <Sheet open={open} onClose={leave} onGone={onClose} title={t("menuEditor.title")}>
        <View className="px-4 pb-2">
          {loading ? (
            <ListSkeleton />
          ) : (
            <LoadError message={t("menuEditor.unavailable")} onRetry={retry} />
          )}
        </View>
      </Sheet>
    );
  return (
    <MenuDraft
      open={open}
      onGone={onClose}
      initial={state}
      choices={entries.map((entry) => ({
        id: entry.id,
        title:
          entry.kind === "app"
            ? entry.app.title
            : entry.kind === "view"
              ? entry.view.title
              : t(entry.label),
        icon: iconOf(entry),
      }))}
      onClose={leave}
    />
  );
}

function MenuDraft({
  open,
  onGone,
  initial,
  choices,
  onClose,
}: {
  open: boolean;
  onGone: () => void;
  initial: MenuState;
  choices: readonly Choice[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const draft = useMenuDraft(initial, choices, onClose, MENU_LACKS);
  const { groups, named, shown, canAdd, canUndo, busy, invalid, notice } = draft;
  const [acting, setActing] = useState<{ name: string; actions: MenuAction[] } | null>(null);
  const [options, setOptions] = useState(false);
  const byId = new Map(choices.map((choice) => [choice.id, choice]));
  const more = choices.filter((choice) => !shown.has(choice.id));
  useEffect(() => {
    if (notice) AccessibilityInfo.announceForAccessibility(notice);
  }, [notice]);

  const act = (name: string, actions: MenuAction[]) => {
    setActing({ name, actions });
    setOptions(true);
  };
  const steps = (up: (() => void) | null, down: (() => void) | null): MenuAction[] => [
    {
      label: t("menuEditor.up"),
      icon: ChevronUp,
      disabled: !up,
      onPress: () => up?.(),
    },
    {
      label: t("menuEditor.down"),
      icon: ChevronDown,
      disabled: !down,
      onPress: () => down?.(),
    },
  ];
  const page = (item: Choice) => {
    const hidden = !shown.has(item.id);
    const { up, down, groups: others } = draft.movesOf(item.id);
    const to = (spot: MenuSpot | null) => spot && (() => draft.movePage(item.id, spot));
    return (
      <Row
        key={item.id}
        testID={`menu-item-${item.id}`}
        leading={
          <View className="size-8 items-center justify-center rounded-lg bg-fill-1">
            {item.icon}
          </View>
        }
        title={item.title}
        trailing={
          <View className="-me-3 flex-row">
            <IconButton
              testID={hidden ? `menu-show-${item.id}` : `menu-hide-${item.id}`}
              icon={hidden ? Plus : Minus}
              label={t(hidden ? "menuEditor.show" : "menuEditor.hide", { name: item.title })}
              disabled={busy}
              onPress={() => draft.movePage(item.id, hidden ? { group: 0, before: null } : null)}
            />
            <IconButton
              icon={Ellipsis}
              label={t("menuEditor.options", { name: item.title })}
              disabled={busy}
              onPress={() =>
                act(item.title, [
                  ...(hidden ? [] : steps(to(up), to(down))),
                  ...others.map(({ index, name }) => ({
                    label: t("phone.settings.moveTo", { name }),
                    icon: FolderInput,
                    onPress: () => draft.movePage(item.id, { group: index, before: null }),
                  })),
                ])
              }
            />
          </View>
        }
      />
    );
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      onGone={onGone}
      title={t("menuEditor.title")}
      footer={
        <View className="gap-2">
          {invalid === 0 ? (
            <Text size="footnote" tone="danger" accessibilityRole="alert">
              {t("menuEditor.invalid")}
            </Text>
          ) : null}
          <Button testID="menu-save" variant="primary" size="lg" busy={busy} onPress={draft.save}>
            {t("menuEditor.save")}
          </Button>
          <View className="flex-row flex-wrap justify-center gap-1">
            {canUndo ? (
              <Button variant="quiet" icon={Undo2} disabled={busy} onPress={draft.undo}>
                {t("menuEditor.undo")}
              </Button>
            ) : null}
            <Button
              testID="menu-reset"
              variant="quiet"
              icon={RotateCcw}
              disabled={busy}
              onPress={draft.reset}
            >
              {t("menuEditor.reset")}
            </Button>
          </View>
        </View>
      }
    >
      <View className="gap-4 px-4 pb-2">
        <Text size="footnote" tone="ink-2" className="px-1">
          {t("phone.settings.menuHint")}
        </Text>
        {groups.map((group, index) => (
          <GroupCard
            key={group.key}
            group={group}
            primary={index === 0}
            name={named[index]?.name ?? ""}
            invalid={invalid === index && index > 0}
            disabled={busy}
            rename={(title) => draft.rename(index, title)}
            onOptions={() =>
              act(named[index]?.name ?? "", [
                ...steps(
                  index > 1 ? () => draft.moveGroup(index, index - 1) : null,
                  index < groups.length - 1 ? () => draft.moveGroup(index, index + 2) : null,
                ),
                {
                  label: t("menuEditor.removeGroup"),
                  icon: FolderX,
                  danger: true,
                  onPress: () => draft.removeGroup(index),
                },
              ])
            }
          >
            {group.items.flatMap((id) => {
              const item = byId.get(id);
              return item ? [page(item)] : [];
            })}
          </GroupCard>
        ))}
        {canAdd ? (
          <ListGroup>
            <Row
              testID="menu-add-group"
              leading={<Tile icon={FolderPlus} />}
              title={t("menuEditor.addGroup")}
              disabled={busy}
              onPress={() => draft.addGroup()}
            />
          </ListGroup>
        ) : (
          <Text size="footnote" tone="ink-2" className="px-1">
            {t("menuEditor.limit", { max: MENU_GROUPS_MAX - 1 })}
          </Text>
        )}
        <ListGroup title={t("shell.rail.more")}>
          {more.length > 0 ? more.map(page) : <Row title={t("phone.settings.menuAllShown")} />}
        </ListGroup>
      </View>
      <Menu
        open={options}
        onClose={() => setOptions(false)}
        title={acting?.name ?? ""}
        actions={acting?.actions ?? []}
      />
    </Sheet>
  );
}

function GroupCard({
  group,
  primary,
  name,
  invalid,
  disabled,
  rename,
  onOptions,
  children,
}: {
  group: MenuDraftGroup;
  /** The chats' own group, which stays first and has no name to change. */
  primary: boolean;
  name: string;
  invalid: boolean;
  disabled: boolean;
  rename: (name: string) => void;
  onOptions: () => void;
  children: ReactNode[];
}) {
  const { t } = useTranslation();
  return (
    <ListGroup title={primary ? name : undefined}>
      {primary ? (
        <Row leading={<Tile icon={MessagesSquare} />} title={t("shell.rail.chats")} />
      ) : (
        <View className="flex-row items-end gap-1 py-2 ps-4 pe-1">
          <View className="flex-1">
            <Field
              label={t("menuEditor.groupName")}
              placeholder={t("menuEditor.groupPlaceholder")}
              error={invalid ? t("menuEditor.titleError") : undefined}
              autoComplete="off"
              editable={!disabled}
              maxLength={MENU_GROUP_TITLE_MAX}
              value={group.title ?? ""}
              onChangeText={rename}
            />
          </View>
          <IconButton
            icon={Ellipsis}
            label={t("menuEditor.options", { name })}
            disabled={disabled}
            onPress={onOptions}
          />
        </View>
      )}
      {children.length > 0 ? children : <Row title={t("phone.settings.menuEmpty")} />}
    </ListGroup>
  );
}
