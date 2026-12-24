import { useWaiting } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { usePathname } from "expo-router";
import {
  Inbox,
  type LucideIcon,
  MessagesSquare,
  PanelsTopLeft,
  Plus,
  SquareKanban,
} from "lucide-react-native";
import { View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { backTo, leaveFor, type Path } from "@/lib/go";

import { CountPill } from "./count";
import { useShell } from "./shell-context";

/** Work holds the board, the routines and the files. */
const TABS: readonly { to: Path; icon: LucideIcon; label: string; pages: readonly string[] }[] = [
  { to: "/", icon: MessagesSquare, label: "shell.sidebar", pages: ["/"] },
  { to: "/waiting", icon: Inbox, label: "shell.forYou.title", pages: ["/waiting"] },
  {
    to: "/board",
    icon: SquareKanban,
    label: "shell.work.tab",
    pages: ["/board", "/routines", "/files"],
  },
  { to: "/company", icon: PanelsTopLeft, label: "shell.workspaceTab", pages: ["/company"] },
];

/** The height the floating tabs take at the foot of a page, over the safe area. */
export const TAB_ROOM = 80;

/**
 * The phone's tabs: a white pill floating over the page, the current tab filled, with a dot while
 * replies are unread and how many things wait for the person, and beside it the lime button that
 * gives a task. They step away while the keyboard is open.
 */
export function TabBar({
  pushed = false,
}: {
  /** Drawn by a page beside the tabs. */
  pushed?: boolean;
}) {
  const { t } = useTranslation();
  const shell = useShell();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const typing = useKeyboardState((state) => state.isVisible);
  const { count } = useWaiting(shell);
  const unread = shell.roster.unreadCount + shell.groups.unread.size;
  if (shell.wide || typing) return null;
  return (
    <View
      pointerEvents="box-none"
      style={{ bottom: Math.max(insets.bottom, 16) }}
      className="absolute inset-x-4 flex-row items-center justify-center gap-2"
    >
      <View
        accessibilityRole="tablist"
        accessibilityLabel={t("shell.tabs")}
        className="h-16 max-w-104 flex-1 flex-row rounded-full bg-elevated p-1.5 shadow-float"
      >
        {TABS.map(({ to, icon, label, pages }) => {
          const current = pages.includes(path);
          const news =
            to === "/" && unread > 0
              ? t("shell.badge.unread", { count: unread })
              : to === "/waiting" && count > 0
                ? t("shell.badge.waiting", { count })
                : null;
          return (
            <View key={to} className="flex-1">
              <Pressable
                testID={`tab-${to}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: current }}
                accessibilityLabel={[t(label), news].filter(Boolean).join(", ")}
                onPress={() => (pushed ? leaveFor : backTo)(to)}
                className={`h-13 items-center justify-center gap-0.5 rounded-full ${current ? "bg-accent" : ""}`}
              >
                <View>
                  <Icon icon={icon} size={20} tone={current ? "accent-ink" : "ink-2"} />
                  {to === "/" && unread > 0 ? (
                    <View className="absolute -end-1 -top-1 size-2.5 rounded-full bg-highlight" />
                  ) : null}
                  {to === "/waiting" ? (
                    <View className="absolute -end-3 -top-2">
                      <CountPill count={count} />
                    </View>
                  ) : null}
                </View>
                <Text
                  size="tab"
                  tone={current ? "accent-ink" : "ink-2"}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                  className="px-1"
                >
                  {t(label)}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>
      <Pressable
        testID="give-task"
        accessibilityLabel={t("shell.give.title")}
        onPress={() => shell.giveTask()}
        className="size-16 items-center justify-center rounded-full bg-highlight shadow-float"
      >
        <Icon icon={Plus} size={24} tone="highlight-ink" />
      </Pressable>
    </View>
  );
}
