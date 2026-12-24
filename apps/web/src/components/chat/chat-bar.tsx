import { joinList, useTranslation } from "@novogent/i18n";
import { useNavigate } from "@tanstack/react-router";
import { AlarmClock, ListTodo, MessageSquarePlus, PanelRight, Plus, Users } from "lucide-react";
import { lazy, Suspense, useState, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { useBotRights } from "@/components/bot-page/rights";
import { useKeyboardOpen } from "@/components/shell/browser";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/shell/menu";
import { useShell } from "@/components/shell/shell-context";
import { TopicsIcon } from "@/components/topics/rail";
import { useTopics } from "@novogent/core/queries";
import { useStartTopic } from "@/components/topics/use-topics";

import { useChatPlace } from "./pane";
import type { PanelTab } from "./panel-state";

const TopicsSheet = lazy(() =>
  import("@/components/topics/topics-sheet").then((module) => ({ default: module.TopicsSheet })),
);
const NewRoutineSheet = lazy(() =>
  import("@/components/routines/new-routine-sheet").then((module) => ({
    default: module.NewRoutineSheet,
  })),
);

const ITEM =
  "pressable relative grid h-11 min-w-0 flex-1 place-items-center rounded-full text-ink-2 aria-[current=page]:text-ink [&_svg]:size-5.5";

/**
 * A phone chat's bar under its composer, icons alone: the Bot's face for the main chat, its topics
 * with how many there are, its routines, the chat's panel, and what can be started with the Bot. A
 * grey pill slides between the first two, whichever is open. It leaves its room to an open
 * on-screen keyboard.
 */
export function ChatBar({
  botId,
  botName,
  hue,
  topic: openId,
  onPanel,
}: {
  botId: string;
  botName: string;
  hue: number;
  /** The topic open, null in the main chat. */
  topic: string | null;
  onPanel: (tab: PanelTab) => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const chatPlace = useChatPlace();
  const { giveTask } = useShell();
  const { may } = useBotRights(botId);
  const keyboard = useKeyboardOpen();
  const startTopic = useStartTopic(botId);
  const list = useTopics(botId).data ?? [];
  // Null until a sheet first opens, which is when its code loads.
  const [sheet, setSheet] = useState<boolean | null>(null);
  const [routine, setRoutine] = useState<boolean | null>(null);
  // Somebody given only conversations with others has no chat of their own here.
  const talks = may("message");
  const assigns = may("assign");
  const shares = may("share");
  const adds = talks || assigns || shares;
  const count = list.length;
  const running = list.filter((each) => each.running && each.id !== openId).length;
  const go = (id: string | null) => void navigate(chatPlace({ botId, topic: id }));
  const items = 2 + Number(assigns) + Number(talks) + Number(adds);
  const place = talks && openId !== null ? 1 : 0;

  return (
    <>
      {keyboard ? null : (
        <nav
          data-chat-bar
          aria-label={t("chat.bar.label", { name: botName })}
          className="relative flex animate-fade"
        >
          {talks || openId !== null ? (
            <span
              aria-hidden
              style={{ width: `${100 / items}%`, translate: `${place * 100}% 0` }}
              className="absolute inset-y-0 start-0 px-1 transition-[translate] duration-200 ease-sheet"
            >
              <span className="block h-full rounded-full bg-fill-2" />
            </span>
          ) : null}
          {talks ? (
            <Item
              item="main"
              label={t("topics.main")}
              current={openId === null}
              onPress={() => go(null)}
            >
              <BotFace botId={botId} hue={hue} size={28} state="idle" />
            </Item>
          ) : null}
          <Item
            item="topics"
            label={joinList(
              [
                t("topics.label"),
                ...(count > 0 ? [t("topics.count", { count })] : []),
                ...(running > 0 ? [t("topics.running", { count: running })] : []),
              ],
              i18n.language,
            )}
            current={openId !== null}
            opens
            onPress={() => setSheet(true)}
          >
            <span className="relative">
              <TopicsIcon />
              {count > 0 ? (
                <span
                  aria-hidden
                  className="absolute -end-4.5 -top-2.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-ink px-1 text-caption font-medium text-elevated tabular-nums ring-2 ring-bg"
                >
                  {/* In full: the button's name says this number, and "99+" would not be part of it. */}
                  {count}
                </span>
              ) : null}
              {running > 0 ? (
                <span
                  aria-hidden
                  data-topics-running
                  className="absolute -start-1.5 -bottom-1 size-2.5 rounded-full bg-success ring-2 ring-bg"
                />
              ) : null}
            </span>
          </Item>
          {may("assign") ? (
            <Item
              item="routines"
              label={t("chat.panel.routines")}
              opens
              onPress={() => onPanel("routines")}
            >
              <AlarmClock aria-hidden strokeWidth={1.85} />
            </Item>
          ) : null}
          <Item item="panel" label={t("chat.panel.label")} opens onPress={() => onPanel("work")}>
            <PanelRight aria-hidden strokeWidth={1.85} />
          </Item>
          {adds ? (
            <Menu>
              <MenuTrigger
                data-chat-bar-item="add"
                aria-label={t("chat.bar.add", { name: botName })}
                title={t("chat.bar.add", { name: botName })}
                className={ITEM}
              >
                <span className="grid size-9 place-items-center rounded-full bg-ink text-bg">
                  <Plus aria-hidden strokeWidth={2} />
                </span>
              </MenuTrigger>
              <MenuContent side="top" align="end" sideOffset={8} className="min-w-60">
                {talks ? (
                  <MenuItem
                    data-action="new-topic"
                    icon={<MessageSquarePlus aria-hidden />}
                    onClick={startTopic}
                  >
                    {t("topics.new")}
                  </MenuItem>
                ) : null}
                {assigns ? (
                  <>
                    <MenuItem
                      data-action="new-routine"
                      icon={<AlarmClock aria-hidden />}
                      onClick={() => setRoutine(true)}
                    >
                      {t("routines.newRoutine")}
                    </MenuItem>
                    <MenuItem
                      data-action="give-task"
                      icon={<ListTodo aria-hidden />}
                      onClick={() => giveTask(botId)}
                    >
                      {t("shell.give.title")}
                    </MenuItem>
                  </>
                ) : null}
                {shares ? (
                  <MenuItem
                    data-action="new-group"
                    icon={<Users aria-hidden />}
                    onClick={() => void navigate({ to: "/groups/new", search: { bots: [botId] } })}
                  >
                    {t("groups.newGroup")}
                  </MenuItem>
                ) : null}
              </MenuContent>
            </Menu>
          ) : null}
        </nav>
      )}
      {sheet === null ? null : (
        <Suspense fallback={null}>
          <TopicsSheet
            botId={botId}
            botName={botName}
            hue={hue}
            topic={openId}
            open={sheet}
            onOpenChange={setSheet}
            onNew={startTopic}
            onGo={go}
          />
        </Suspense>
      )}
      {routine === null ? null : (
        <Suspense fallback={null}>
          <NewRoutineSheet
            botId={botId}
            botName={botName}
            open={routine}
            onOpenChange={setRoutine}
            onCreated={() => onPanel("routines")}
          />
        </Suspense>
      )}
    </>
  );
}

/** One place of the bar: the chat it goes to, or the sheet it `opens`. */
function Item({
  item,
  label,
  current = false,
  opens = false,
  onPress,
  children,
}: {
  item: string;
  label: string;
  current?: boolean;
  opens?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-chat-bar-item={item}
      {...(item === "topics" ? { "data-menu": "topics" } : {})}
      aria-haspopup={opens ? "dialog" : undefined}
      aria-current={current ? "page" : undefined}
      aria-label={label}
      title={label}
      onClick={onPress}
      className={ITEM}
    >
      {children}
    </button>
  );
}
