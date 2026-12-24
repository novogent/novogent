import { useTranslation } from "@novogent/i18n";
import { Text } from "@novogent/ui-native/components/text";
import { usePathname } from "expo-router";
import { Pressable, View } from "react-native";

import { useShell } from "@/components/shell/shell-context";
import { type Path, swap } from "@/lib/go";

const SECTIONS: readonly { to: Path; label: string }[] = [
  { to: "/board", label: "shell.board" },
  { to: "/routines", label: "shell.rail.routines" },
  { to: "/files", label: "shell.files" },
];

/**
 * On a phone the board, the routines and the files are one tab, Work, and a switch under the page's
 * title moves between them in place, so Back leaves the three for where they were opened. An iPad
 * reaches them from its menu instead. It goes to the page's `lead`.
 */
export function WorkSwitch() {
  const { t } = useTranslation();
  const path = usePathname();
  if (useShell().wide) return null;
  return (
    <View
      testID="work-switch"
      accessibilityRole="tablist"
      accessibilityLabel={t("shell.work.sections")}
      className="flex-row rounded-full bg-fill-2 p-1"
    >
      {SECTIONS.map((section) => {
        const current = path === section.to;
        return (
          <Pressable
            key={section.to}
            testID={`work-${section.to.slice(1)}`}
            accessibilityRole="tab"
            accessibilityLabel={t(section.label)}
            accessibilityState={{ selected: current }}
            hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => {
              if (!current) swap(section.to);
            }}
            className={`min-h-9 flex-1 items-center justify-center rounded-full px-2 py-1 ${
              current ? "bg-elevated shadow-float" : ""
            }`}
          >
            <Text
              size="subhead"
              strong
              tone={current ? "ink" : "ink-2"}
              // Three names share the width of a phone; larger ones would break within a word.
              maxFontSizeMultiplier={1.4}
              className="text-center"
            >
              {t(section.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * The large title a Work section's page shows: on a phone the tab's name, Work, since the switch
 * under it names the section; on an iPad the section's own.
 */
export function useWorkTitle(title: string): string {
  const { t } = useTranslation();
  return useShell().wide ? title : t("shell.work.tab");
}
