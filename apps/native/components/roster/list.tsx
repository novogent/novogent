import type { Topic } from "@novogent/api/schemas/topics";
import {
  filteredLines,
  groupRosterRow,
  PINNED_PLACE,
  rosterBlocks,
  type RosterBlock,
  type RosterLine,
  type RosterRow,
} from "@novogent/core";
import { useRowTopicList, useSectionChanges, useStartingTopic } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Icon } from "@novogent/ui-native/components/icon";
import { Card } from "@novogent/ui-native/components/list";
import { Menu, type MenuAction } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { useToast } from "@novogent/ui-native/components/toast";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FolderOutput,
  FolderPlus,
  House,
  Pencil,
  PencilLine,
  Pin,
  PinOff,
  Plus,
  Trash2,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useShell } from "@/components/shell/shell-context";
import { TopicMenu } from "@/components/topics/topic-menu";
import { TopicRow } from "@/components/topics/topic-row";
import { useStartTopic } from "@/components/topics/use-topics";
import { go } from "@/lib/go";

import { GroupRow } from "./group-row";
import { BotRow } from "./row";

/** Section changes from the list and its menus. */
export function useSectionActions() {
  const { roster, setNaming } = useShell();
  return useSectionChanges(roster, setNaming);
}

/**
 * The roster's rows and sections on one white card, in the person's order. Working and Waiting keep
 * only the chats at work or waiting for the person, flat and without sections.
 */
export function RosterList() {
  const { t } = useTranslation();
  const { roster, layout, groups, listFilter, selectedId, selectedGroup } = useShell();
  const input = useMemo(
    () => ({
      rows: roster.rows,
      groups: [...groups.groups, ...groups.closed].map((group) =>
        groupRosterRow(group, groups.unread.has(group.id)),
      ),
      sections: layout.sections,
      looseAt: layout.looseAt,
      folded: layout.folded,
      pinned: layout.pinned,
      selectedId,
      selectedGroup,
    }),
    [roster.rows, groups.groups, groups.closed, groups.unread, layout, selectedId, selectedGroup],
  );
  const blocks = useMemo(() => rosterBlocks(input), [input]);
  const kept = useMemo(
    () => (listFilter === "all" ? null : filteredLines(input, listFilter)),
    [input, listFilter],
  );
  if (kept?.length === 0)
    return (
      <Text size="footnote" tone="ink-2" className="px-4 py-8 text-center">
        {t(listFilter === "waiting" ? "roster.filter.noneWaiting" : "roster.filter.noneWorking")}
      </Text>
    );
  return (
    <>
      <Card className="px-1">
        {kept
          ? kept.map((line) => <Line key={lineKey(line)} line={line} />)
          : blocks.map((block, index) => (
              <View key={block.id}>
                {block.header ? (
                  <SectionHead
                    block={block}
                    up={blocks[index - 1]?.place ?? null}
                    down={blocks[index + 1]?.place ?? null}
                  />
                ) : null}
                {block.lines.map((line) => (
                  <Line key={lineKey(line)} line={line} />
                ))}
              </View>
            ))}
      </Card>
      <NameSheet />
    </>
  );
}

const lineKey = (line: RosterLine) =>
  line.kind === "empty" ? `empty:${line.sectionId}` : `${line.kind}:${line.row.id}`;

function Line({ line }: { line: RosterLine }) {
  const { t } = useTranslation();
  const { roster, selectedGroup } = useShell();
  if (line.kind === "row") return <BotLine row={line.row} />;
  if (line.kind === "group")
    return <GroupRow row={line.row} now={roster.now} selected={line.row.id === selectedGroup} />;
  return (
    <Text size="footnote" tone="ink-2" className="px-4 pt-1 pb-3">
      {t("sections.emptyTouch")}
    </Text>
  );
}

/** How many topics stand under a Bot before the person asks for more. */
const SHOWN = 3;

function BotLine({ row }: { row: RosterRow }) {
  const { t } = useTranslation();
  const { roster, wide, selectedId } = useShell();
  const [menu, setMenu] = useState(false);
  const [room, setRoom] = useState(SHOWN);
  const [topicMenu, setTopicMenu] = useState<Topic | null>(null);
  const start = useStartTopic(row.id);
  const starting = useStartingTopic(row.id);
  const here = wide && row.id === selectedId;
  const topics = useRowTopicList(row, { seen: true, opens: here });
  const running = topics.list.filter((topic) => topic.running).length;
  const count = t("topics.count", { count: topics.list.length });
  return (
    <View className={topics.open ? "rounded-2xl bg-fill-1" : ""}>
      <BotRow
        row={row}
        now={roster.now}
        selected={here}
        onMenu={() => setMenu(true)}
        end={
          topics.list.length > 0 ? (
            <Pressable
              testID={`topics-${row.id}`}
              accessibilityRole="button"
              accessibilityState={{ expanded: topics.open }}
              accessibilityLabel={[
                row.bot.name,
                count,
                running > 0 ? t("topics.running", { count: running }) : null,
              ]
                .filter(Boolean)
                .join(", ")}
              hitSlop={8}
              onPress={topics.toggle}
              className="me-2 min-h-7 flex-row items-center gap-1 rounded-full bg-fill-1 px-2.5 active:bg-fill-2"
            >
              {running > 0 && !topics.open ? (
                <View className="size-1.75 rounded-full bg-success" />
              ) : null}
              <Text size="caption" tone="ink-2" strong className="tabular-nums">
                {count}
              </Text>
              <Icon icon={topics.open ? ChevronUp : ChevronDown} size={12} tone="ink-2" />
            </Pressable>
          ) : null
        }
      />
      {topics.open ? (
        <View className="ps-14 pb-1">
          {topics.list.slice(0, room).map((topic) => (
            <TopicRow
              key={topic.id}
              botId={row.id}
              topic={topic}
              onMenu={() => setTopicMenu(topic)}
            />
          ))}
          <View className="flex-row justify-between">
            {row.can.message ? (
              <Button variant="quiet" size="sm" icon={Plus} busy={starting} onPress={start}>
                {t("topics.new")}
              </Button>
            ) : (
              <View />
            )}
            {topics.list.length > SHOWN ? (
              <Button
                variant="quiet"
                size="sm"
                onPress={() => setRoom((was) => (was < topics.list.length ? was + 20 : SHOWN))}
              >
                {room < topics.list.length
                  ? t("topics.showMore", { count: topics.list.length - room })
                  : t("topics.showLess")}
              </Button>
            ) : null}
          </View>
        </View>
      ) : null}
      <BotMenu row={row} open={menu} onClose={() => setMenu(false)} />
      {topicMenu ? (
        <TopicMenu botId={row.id} topic={topicMenu} onClose={() => setTopicMenu(null)} />
      ) : null}
    </View>
  );
}

/** What can be done with a Bot from the list; filing it opens the sections as a second list. */
function BotMenu({ row, open, onClose }: { row: RosterRow; open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { roster, layout } = useShell();
  const sections = useSectionActions();
  const start = useStartTopic(row.id);
  const toast = useToast();
  const [moving, setMoving] = useState(false);
  const onHome = roster.primaryId === row.id;
  const here = roster.sections.find((section) => section.id === row.sectionId);
  const about = () => go(`/bots/${row.id}/about`);
  const pinned = layout.pinned.includes(row.id);
  const actions: MenuAction[] = [];
  if (row.can.message) {
    actions.push({ label: t("topics.new"), icon: Plus, onPress: start });
    actions.push({
      label: t(onHome ? "roster.menu.leaveHome" : "roster.menu.home"),
      icon: House,
      onPress: () =>
        void roster
          .setPrimary(onHome ? null : row.id)
          .catch(() => toast({ text: t("roster.home.failed") })),
    });
  }
  actions.push({
    label: t(pinned ? "roster.menu.unpin" : "roster.menu.pin"),
    icon: pinned ? PinOff : Pin,
    onPress: () => layout.setPinned(row.id, !pinned),
  });
  if (row.can.manage) actions.push({ label: t("roster.menu.edit"), icon: Pencil, onPress: about });
  if (roster.canSort)
    actions.push(
      roster.sections.length > 0
        ? { label: t("roster.menu.move"), icon: FolderOutput, onPress: () => setMoving(true) }
        : {
            label: t("roster.menu.newSection"),
            icon: FolderPlus,
            onPress: () => sections.startNew([row.id]),
          },
    );
  if (row.bot.profileName !== "default" && roster.canMake)
    actions.push({ label: t("roster.menu.delete"), icon: Trash2, danger: true, onPress: about });
  return (
    <>
      <Menu open={open} onClose={onClose} title={row.bot.name} actions={actions} />
      <Menu
        open={moving}
        onClose={() => setMoving(false)}
        title={t("roster.menu.move")}
        actions={[
          ...roster.sections.map((section) => ({
            label: section.name,
            icon: section.id === row.sectionId ? Check : FolderOutput,
            onPress: () => void sections.file([row.id], section.id),
          })),
          {
            label: t("roster.menu.newSection"),
            icon: FolderPlus,
            onPress: () => sections.startNew([row.id]),
          },
          ...(here
            ? [
                {
                  label: t("roster.menu.takeOut", { name: here.name }),
                  icon: FolderOutput,
                  onPress: () => void sections.file([row.id], null),
                },
              ]
            : []),
        ]}
      />
    </>
  );
}

/** A section's name, which folds it; folded it shows who is in it and whether anything is new. */
function SectionHead({
  block,
  up,
  down,
}: {
  block: RosterBlock;
  up: number | null;
  down: number | null;
}) {
  const { t } = useTranslation();
  const { roster, layout } = useShell();
  const actions = useSectionActions();
  const [menu, setMenu] = useState(false);
  const { section, folded, members, unread } = block;
  const pinned = block.id === PINNED_PLACE;
  const name = section?.name ?? t(pinned ? "sections.pinned" : "sections.loose");
  const list: MenuAction[] = [];
  if (section && roster.canSort)
    list.push({
      label: t("sections.rename"),
      icon: PencilLine,
      onPress: () => actions.startRename(section),
    });
  // The pinned chats stay first.
  if (!pinned && up !== null)
    list.push({
      label: t("sections.moveUp"),
      icon: ArrowUp,
      onPress: () => layout.move(block.id, up),
    });
  if (!pinned && down !== null)
    list.push({
      label: t("sections.moveDown"),
      icon: ArrowDown,
      onPress: () => layout.move(block.id, down),
    });
  if (section && roster.canSort)
    list.push({
      label: t("sections.delete"),
      icon: Trash2,
      danger: true,
      onPress: () => void actions.remove(section),
    });
  const hold = () => {
    if (list.length > 0) setMenu(true);
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: !folded }}
        accessibilityLabel={[name, unread > 0 ? t("sections.unread", { count: unread }) : null]
          .filter(Boolean)
          .join(", ")}
        accessibilityActions={
          list.length > 0 ? [{ name: "menu", label: t("sections.more", { name }) }] : undefined
        }
        onAccessibilityAction={hold}
        onPress={() => layout.setFolded(block.id, !folded)}
        onLongPress={hold}
        className="min-h-11 flex-row items-center gap-2 rounded-2xl px-3 pt-1 active:bg-fill-1"
      >
        <Text size="footnote" tone="ink-2" strong numberOfLines={1} className="flex-1">
          {name}
        </Text>
        {folded ? (
          <View className="flex-row items-center gap-1">
            {members.slice(0, 5).map((row) => (
              <BotFace key={row.id} botId={row.id} size={22} state={row.face} />
            ))}
            {members.length > 5 ? (
              <Text size="caption" tone="ink-2">
                +{members.length - 5}
              </Text>
            ) : null}
            {unread > 0 ? <View className="ms-1 size-2.5 rounded-full bg-accent" /> : null}
          </View>
        ) : null}
        <Icon icon={folded ? ChevronRight : ChevronDown} size={16} tone="ink-3" />
      </Pressable>
      <Menu open={menu} onClose={() => setMenu(false)} title={name} actions={list} />
    </>
  );
}

/** Names a new section, or one the person renames. */
function NameSheet() {
  const { t } = useTranslation();
  const { naming, setNaming } = useShell();
  const actions = useSectionActions();
  const [name, setName] = useState("");
  const [last, setLast] = useState(naming);
  if (last !== naming) {
    setLast(naming);
    setName(naming?.mode === "rename" ? naming.name : "");
  }
  const save = () => {
    const clean = name.trim();
    if (!naming || !clean) return;
    setNaming(null);
    if (naming.mode === "new") void actions.create(clean, naming.botIds);
    else if (clean !== naming.name) void actions.rename(naming.id, clean);
  };
  return (
    <Sheet
      open={naming !== null}
      onClose={() => setNaming(null)}
      title={t(naming?.mode === "rename" ? "sections.rename" : "shell.newSection")}
      footer={
        <Button variant="primary" size="lg" disabled={!name.trim()} onPress={save}>
          {t("sections.save")}
        </Button>
      }
    >
      <View className="px-5 pb-2">
        <Field
          label={t("sections.name")}
          placeholder={t("sections.placeholder")}
          value={name}
          onChangeText={setName}
          onSubmitEditing={save}
          maxLength={40}
          autoFocus
          returnKeyType="done"
        />
      </View>
    </Sheet>
  );
}
