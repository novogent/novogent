import type { AskFirstState, ControlTarget, Goal, Loop } from "@novogent/api/schemas/chat";
import type { Thinking } from "@novogent/api/schemas/models";
import { useLoopWords, useRoutineWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import type { BotFaceState } from "@novogent/tokens";
import { IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  AlarmClock,
  CheckCheck,
  Columns2,
  Copy,
  Download,
  Ellipsis,
  Info,
  ListChecks,
  Monitor,
  PictureInPicture2,
  PanelRight,
  Pin,
  Search,
  Share,
  ShieldOff,
  ShieldCheck,
  Target,
  Pause,
  Play,
  Repeat,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { useBotRights } from "@/components/bot-page/rights";
import { BackButton } from "@/components/back-button";
import { BotFace, type FacePlay } from "@/components/bot-face";
import { ComputerChip } from "@/components/computer/status-chip";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/shell/menu";

import { TopicsButton } from "@/components/topics/topics-button";
import { useTopic, useTopicName } from "@/components/topics/use-topics";
import { openChatWindow } from "@/lib/desktop";

import { chatDisc } from "./disc";
import { usePaneId } from "./pane";
import type { PanelTab } from "./panel-state";
import { ThinkingSub } from "./thinking-sub";
import { GoalTermList } from "./goal-terms";
import { ReadRepliesItem } from "./read-replies-item";
import { WidthSub } from "./width-sub";

/** A button of the wide header's track; the one whose panel is open is lifted. */
const TRACK_ITEM =
  "pressable flex h-8.5 min-w-10 island-top:h-[calc(var(--ng-bar-control)-0.25rem)] flex-none items-center justify-center gap-2 rounded-full text-subhead font-medium text-ink-2 hover:text-ink aria-pressed:bg-elevated aria-pressed:text-ink aria-pressed:shadow-float data-popup-open:bg-elevated data-popup-open:text-ink data-popup-open:shadow-float [&_svg]:size-4.5";

/** The dot before the Bot's status line: green while it works, amber while it waits for someone. */
const STATUS_DOT: Record<BotFaceState, string> = {
  idle: "bg-ink-3",
  typing: "bg-ink-3",
  listening: "bg-success",
  thinking: "bg-success",
  working: "bg-success",
  speaking: "bg-success",
  waiting: "bg-warning",
  done: "bg-success",
  error: "bg-danger",
  offline: "bg-ink-3",
};

/**
 * The chat's header: the Bot's face, name and what it is doing (in a topic, the topic's name over
 * the Bot's and what it is doing), then the call, one track with its topics, its routines and the
 * side panel (a phone has them in `ChatBar`), and the chat menu. Wide, it heads the chat's white panel; on a phone it
 * stands on the grey ground with Back and round white buttons.
 */
export function ChatHeader({
  botId,
  hue,
  name,
  faceState,
  playing,
  status,
  wide,
  showBack,
  scrolled,
  topic,
  goal,
  loop,
  askFirst,
  thinking,
  onControl,
  onGoalTerms,
  onAskFirst,
  onChangeModel,
  onFind,
  onPins,
  pinCount,
  onCopy,
  onExport,
  onShare,
  onInfo,
  details,
  onOpenBeside,
  onClose,
  actions,
}: {
  botId: string;
  hue: number;
  name: string;
  faceState: BotFaceState;
  /** An expression its face plays over its state. */
  playing: FacePlay | null;
  status: string;
  /** The wide frame's panel, rather than a phone's screen. */
  wide: boolean;
  showBack: boolean;
  scrolled: boolean;
  /** The topic open, null in the Bot Chat. */
  topic: string | null;
  goal: Goal | null;
  loop: Loop | null;
  askFirst: AskFirstState | null;
  /** The open chat's thinking level, as the chat's info reports it. */
  thinking: Thinking | undefined;
  onControl: (target: ControlTarget, action: ControlAction) => Promise<void>;
  /** Opens what ends the goal, to change it. */
  onGoalTerms: () => void;
  onAskFirst: (on: boolean) => void;
  /** Absent for a person who does not manage the Bot. */
  onChangeModel?: (() => void) | undefined;
  onFind: () => void;
  onPins: () => void;
  /** How many messages the chat has pinned, shown beside its menu item. */
  pinCount: number;
  onCopy: () => void;
  onExport: () => void;
  onShare: (() => void) | null;
  onInfo: () => void;
  /** The side panel beside a wide chat: the tab it shows, null while closed. */
  details?: { tab: PanelTab | null; onTab: (tab: PanelTab | null) => void } | undefined;
  /** Opens another chat beside this one; absent where there is no room for one more. */
  onOpenBeside?: (() => void) | undefined;
  /** Closes this chat when it sits beside another. */
  onClose?: (() => void) | undefined;
  /** Drawn before the topics: the call button. */
  actions?: ReactNode;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { may } = useBotRights(botId);
  const openTopic = useTopic(botId, topic);
  const topicName = useTopicName();
  const title = openTopic ? topicName(openTopic) : name;
  const line = openTopic ? [name, status].filter(Boolean).join(" · ") : status;
  const menuId = usePaneId("chat-menu");
  const disc = chatDisc(wide);
  const working = faceState === "thinking" || faceState === "working";
  const menu = (
    <Menu>
      <MenuTrigger
        id={menuId}
        aria-label={t("chat.menu.label")}
        title={t("chat.menu.label")}
        className={disc}
      >
        <Ellipsis aria-hidden />
      </MenuTrigger>
      <MenuContent align="end" className="min-w-60">
        <MenuItem data-item="find" onClick={onFind} icon={<Search aria-hidden />}>
          {t("chat.menu.find")}
        </MenuItem>
        <MenuItem data-item="pins" onClick={onPins} icon={<Pin aria-hidden />}>
          {t("chat.menu.pins")}
          {pinCount > 0 ? <span className="ms-1.5 text-ink-3 tabular-nums">{pinCount}</span> : null}
        </MenuItem>
        <MenuItem onClick={onCopy} icon={<Copy aria-hidden />}>
          {t("chat.menu.copy")}
        </MenuItem>
        <MenuItem data-item="export" onClick={onExport} icon={<Download aria-hidden />}>
          {t("chat.menu.export")}
        </MenuItem>
        {onShare ? (
          <MenuItem onClick={onShare} icon={<Share aria-hidden />}>
            {t("chat.menu.share")}
          </MenuItem>
        ) : null}
        <MenuSeparator />
        {onChangeModel ? (
          <ThinkingSub
            botId={botId}
            name={name}
            thinking={thinking}
            onChangeModel={onChangeModel}
          />
        ) : null}
        <MenuItem
          data-item="computer"
          onClick={() => void navigate({ to: "/bots/$botId/computer", params: { botId } })}
          icon={<Monitor aria-hidden />}
        >
          {t("chat.tools.computer", { name })}
        </MenuItem>
        {askFirst === "on" ? (
          <MenuItem
            data-item="ask-first"
            onClick={() => onAskFirst(false)}
            icon={<ShieldOff aria-hidden />}
          >
            {t("asks.stopAsking.action")}
          </MenuItem>
        ) : askFirst === "off" ? (
          <MenuItem
            data-item="ask-first"
            onClick={() => onAskFirst(true)}
            icon={<ShieldCheck aria-hidden />}
          >
            {t("asks.stopAsking.resume")}
          </MenuItem>
        ) : null}
        {may("message") ? <ReadRepliesItem botId={botId} /> : null}
        <MenuSeparator />
        {wide ? <WidthSub /> : null}
        <MenuItem data-item="info" onClick={onInfo} icon={<Info aria-hidden />}>
          {t("chat.menu.info")}
        </MenuItem>
        {onOpenBeside ? (
          <MenuItem data-item="beside" onClick={onOpenBeside} icon={<Columns2 aria-hidden />}>
            {t("chat.menu.openBeside")}
          </MenuItem>
        ) : null}
        {openChatWindow ? (
          <MenuItem
            data-item="own-window"
            onClick={() =>
              openChatWindow?.(
                topic ? `/bots/${botId}?topic=${encodeURIComponent(topic)}` : `/bots/${botId}`,
              )
            }
            icon={<PictureInPicture2 aria-hidden />}
          >
            {t("chat.menu.ownWindow")}
          </MenuItem>
        ) : null}
      </MenuContent>
    </Menu>
  );

  const statusLine = (
    <span
      className={cn(
        "flex min-w-0 items-center gap-1.5",
        // The name keeps its room; the status beside it gives way first.
        wide && "shrink-[99999]",
        wide ? "text-footnote" : "text-caption",
      )}
    >
      <span aria-hidden className={cn("size-1.75 flex-none rounded-full", STATUS_DOT[faceState])} />
      <span
        className={cn(
          "truncate",
          wide && "@max-md:sr-only",
          working ? "text-shimmer" : "text-ink-2",
        )}
        aria-live="polite"
      >
        {line}
      </span>
    </span>
  );

  return (
    <header
      data-scrolled={(!wide && scrolled) || undefined}
      className={cn(
        "@container island-top:title-bar relative z-10 shrink-0",
        !wide && "scroll-edge",
      )}
    >
      <div
        className={cn(
          "flex items-center",
          wide ? "h-(--ng-bar-h) gap-2 ps-4 pe-2" : "mx-auto h-13 max-w-184 gap-2.5 px-4",
        )}
      >
        {showBack ? <BackButton destination={{ to: "/" }} /> : null}
        <Link
          to="/bots/$botId/about"
          params={{ botId }}
          className={cn(
            "pressable flex min-h-11 min-w-0 items-center gap-2.5 rounded-2xl pe-2 focus-visible:-outline-offset-2 island-top:min-h-0",
            // Wide, only the face and the name: the rest of the row moves the desktop app's window.
            !wide && "flex-1",
          )}
        >
          <BotFace
            botId={botId}
            hue={hue}
            size={wide ? 32 : 40}
            state={faceState}
            playing={playing}
            featured
          />
          <span className={cn("min-w-0", wide && "flex items-baseline")}>
            <span
              data-chat-title
              className={cn(
                "block truncate font-heading text-body leading-5",
                wide && "min-w-0 compact:text-title",
              )}
            >
              {title}
            </span>
            {wide ? null : statusLine}
            <span className="sr-only">{t("chat.openBot")}</span>
          </span>
        </Link>
        {wide ? statusLine : null}
        {wide ? <span aria-hidden className="min-w-6 flex-1 @max-lg:min-w-0" /> : null}
        {actions}
        {wide ? (
          <div
            data-chat-track
            className="flex flex-none items-center rounded-full bg-fill-2 p-0.75 island-top:p-0.5"
          >
            <TopicsButton
              botId={botId}
              botName={name}
              topic={topic}
              className={cn(TRACK_ITEM, "ps-3 pe-3.5 text-ink")}
            />
            {details ? (
              <>
                {may("assign") ? (
                  <button
                    type="button"
                    data-tool="routines"
                    aria-pressed={details.tab === "routines"}
                    aria-label={t("chat.panel.routines")}
                    title={t("chat.panel.routines")}
                    onClick={() => details.onTab(details.tab === "routines" ? null : "routines")}
                    // Beside an open panel there is room for one of the two: the one that closes it.
                    className={cn(
                      TRACK_ITEM,
                      details.tab && details.tab !== "routines" && "@max-md:hidden",
                    )}
                  >
                    <AlarmClock aria-hidden strokeWidth={1.85} />
                  </button>
                ) : null}
                <button
                  type="button"
                  data-tool="panel"
                  aria-pressed={details.tab !== null && details.tab !== "routines"}
                  aria-label={t(details.tab ? "chat.panel.hide" : "chat.panel.show")}
                  title={t(details.tab ? "chat.panel.hide" : "chat.panel.show")}
                  onClick={() => details.onTab(details.tab ? null : "info")}
                  className={cn(TRACK_ITEM, details.tab === "routines" && "@max-md:hidden")}
                >
                  <PanelRight aria-hidden strokeWidth={1.85} />
                </button>
              </>
            ) : null}
          </div>
        ) : null}
        {menu}
        {onClose ? (
          <IconButton
            data-close-beside
            onClick={onClose}
            label={t(openTopic ? "chat.beside.closeTopic" : "chat.beside.close", { name: title })}
            className="island-top:size-(--ng-bar-control)"
          >
            <X aria-hidden />
          </IconButton>
        ) : null}
      </div>
      {/* The row hides itself when no chip has anything to say (the computer's chip decides alone). */}
      <div
        className={cn(
          "flex flex-wrap gap-2 empty:hidden",
          wide ? "px-5 pb-3" : "mx-auto max-w-184 px-4 pb-2 sm:px-6",
        )}
      >
        <ComputerChip botId={botId} />
        {goal ? (
          <GoalChip
            goal={goal}
            onGoal={(action) => onControl("goal", action)}
            onTerms={onGoalTerms}
          />
        ) : null}
        {loop ? <LoopChip loop={loop} onAction={(action) => onControl("loop", action)} /> : null}
      </div>
    </header>
  );
}

type ControlAction = "pause" | "resume" | "clear";

/**
 * The chat's loop (`/loop`): what it runs, how often and how many times. Stopping a finished loop
 * only takes its chip away.
 */
function LoopChip({
  loop,
  onAction,
}: {
  loop: Loop;
  onAction: (action: ControlAction) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { label, title } = useLoopWords(loop);
  const { moment } = useRoutineWords();
  const [busy, setBusy] = useState(false);
  const paused = loop.status === "paused";
  const done = loop.status === "done";
  const run = (action: ControlAction) => {
    setBusy(true);
    onAction(action)
      .catch(() => toast.error(t("chat.loop.failed")))
      .finally(() => setBusy(false));
  };
  return (
    <Menu>
      <MenuTrigger
        data-chip="loop"
        data-status={loop.status}
        disabled={busy}
        className="pressable inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full bg-fill-1 px-3 text-footnote text-ink-2 pointer-coarse:min-h-11"
      >
        {paused ? (
          <Pause aria-hidden className="size-3.5" />
        ) : (
          <Repeat aria-hidden className={cn("size-3.5", !done && "text-accent")} />
        )}
        <span className="truncate">{label}</span>
      </MenuTrigger>
      <MenuContent align="start" className="max-w-80">
        <div className="px-3 py-2">
          <p className="text-caption text-ink-2">{title}</p>
          <p className="text-subhead font-medium break-words">{loop.prompt}</p>
          {loop.until ? (
            <p className="text-caption break-words text-ink-2">
              {t("chat.loop.until", { until: loop.until })}
            </p>
          ) : null}
          <p className="text-caption text-ink-2 tabular-nums">
            {loop.times > 0
              ? t("chat.loop.ranOf", { runs: loop.runs, times: loop.times })
              : t("chat.loop.ran", { count: loop.runs })}
          </p>
          {loop.heldByGoal ? (
            <p className="text-caption text-ink-2">{t("chat.loop.heldByGoal")}</p>
          ) : loop.status === "active" && loop.nextRunAt !== null ? (
            <p className="text-caption text-ink-2">
              {t("chat.loop.next", { time: moment(loop.nextRunAt * 1000) })}
            </p>
          ) : null}
        </div>
        <MenuSeparator />
        {done ? null : paused ? (
          <MenuItem onClick={() => run("resume")} icon={<Play aria-hidden />}>
            {t("chat.loop.resume")}
          </MenuItem>
        ) : (
          <MenuItem onClick={() => run("pause")} icon={<Pause aria-hidden />}>
            {t("chat.loop.pause")}
          </MenuItem>
        )}
        <MenuItem onClick={() => run("clear")} icon={<X aria-hidden />}>
          {done ? t("chat.loop.dismiss") : t("chat.loop.stop")}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

function GoalChip({
  goal,
  onGoal,
  onTerms,
}: {
  goal: Goal;
  onGoal: (action: ControlAction) => Promise<void>;
  onTerms: () => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const paused = goal.status === "paused";
  const done = goal.status === "done";
  const run = (action: "pause" | "resume" | "clear") => {
    setBusy(true);
    onGoal(action)
      .catch(() => toast.error(t("chat.goal.failed")))
      .finally(() => setBusy(false));
  };
  return (
    <Menu>
      <MenuTrigger
        data-chip="goal"
        data-status={goal.status}
        disabled={busy}
        className="pressable inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full bg-accent-soft px-3 text-footnote text-accent pointer-coarse:min-h-11"
      >
        {paused ? (
          <Pause aria-hidden className="size-3.5" />
        ) : done ? (
          <CheckCheck aria-hidden className="size-3.5" />
        ) : (
          <Target aria-hidden className="size-3.5" />
        )}
        <span className="font-medium">
          {t(done ? "chat.goal.done" : paused ? "chat.goal.paused" : "chat.goal.working")}
        </span>
        <span className="truncate">{goal.title}</span>
      </MenuTrigger>
      <MenuContent align="start" className="max-w-80">
        <div className="flex flex-col gap-1.5 px-3 py-2">
          <div>
            <p className="text-caption text-ink-2">
              {t(done ? "chat.goal.done" : "chat.goal.workingToward")}
            </p>
            <p className="text-subhead font-medium break-words">{goal.title}</p>
          </div>
          <GoalTermList goal={goal} />
          {goal.check ? (
            <p data-goal-check className="text-footnote text-pretty text-ink-2">
              {goal.check.met
                ? goal.check.reason
                : t("chat.goal.missing", { reason: goal.check.reason })}
            </p>
          ) : null}
          <p className="text-caption text-ink-2 tabular-nums">
            {t("chat.goal.turns", { used: goal.turnsUsed, max: goal.maxTurns })}
          </p>
        </div>
        <MenuSeparator />
        {done ? null : paused ? (
          <MenuItem onClick={() => run("resume")} icon={<Play aria-hidden />}>
            {t("chat.goal.keepGoing")}
          </MenuItem>
        ) : (
          <MenuItem onClick={() => run("pause")} icon={<Pause aria-hidden />}>
            {t("chat.goal.pause")}
          </MenuItem>
        )}
        <MenuItem data-item="goal-terms" onClick={onTerms} icon={<ListChecks aria-hidden />}>
          {t("chat.goal.terms.edit")}
        </MenuItem>
        <MenuItem onClick={() => run("clear")} icon={<X aria-hidden />}>
          {t("chat.goal.clear")}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
