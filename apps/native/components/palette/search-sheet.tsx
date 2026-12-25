import {
  addPaletteRecent,
  markedPieces,
  PALETTE_RECENT_KEY,
  type PaletteSection,
  type PaletteTarget,
  type Ranked,
  readPaletteRecents,
} from "@novogent/core";
import {
  type PaletteRow,
  paletteSource,
  type PaletteViewSection,
  paletteVisit,
  usePaletteEntries,
  usePaletteView,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import { Check, RotateCw } from "lucide-react-native";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCSSVariable } from "uniwind";

import { AppIcon } from "@/components/app-icon";
import { BotFace } from "@/components/bot-face";
import { MachineLabel, MachineStatus, useBotMachines } from "@/components/roster/machines";
import { MenuEditor } from "@/components/shell/menu-editor";
import { useShell } from "@/components/shell/shell-context";
import { useSession } from "@/lib/session";

import {
  LACKS,
  openPalettePage,
  paletteAddress,
  paletteIcon,
  usePreferences,
  useRunTarget,
} from "./run";

/**
 * Search over everything the open workspace holds: pages, Bots, topics, routines, messages and
 * commands. Each opening starts from an empty field with what was opened last.
 */
export function SearchSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const run = useRunTarget({ editMenu: () => setEditing(true) });
  /** What was chosen that may open a sheet of its own, which waits until this one has left. */
  const chosen = useRef<PaletteTarget | null>(null);
  const choose = (target: PaletteTarget) => {
    const page = paletteAddress(target);
    if (page) openPalettePage(page);
    else chosen.current = target;
    onClose();
  };
  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        onGone={() => {
          const target = chosen.current;
          chosen.current = null;
          if (target) run(target);
        }}
        title={t("common.search")}
        fills
      >
        {open ? <SearchBody onChoose={choose} /> : null}
      </Sheet>
      {editing ? <MenuEditor onClose={() => setEditing(false)} /> : null}
    </>
  );
}

function SearchBody({ onChoose }: { onChoose: (target: PaletteTarget) => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { storage } = useSession();
  const { roster, selectedId } = useShell();
  const machines = useBotMachines();
  const [query, setQuery] = useState("");
  const [recents] = useState(() => readPaletteRecents(storage.getItem(PALETTE_RECENT_KEY)));
  const { theme, language } = usePreferences();
  const { prepared, states, partial, retry } = usePaletteEntries({
    open: true,
    query,
    roster,
    selectedId,
    machines,
    theme,
    language,
    // The help it offers is of the web's shortcuts, which the phone app does not have.
    keyboard: false,
    lacks: LACKS,
  });
  const { typed, loading, choosable, pending, missing, nothing, count } = usePaletteView({
    prepared,
    states,
    partial,
    query,
    recents,
  });
  const said = typed && !loading ? t("palette.count", { count }) : "";
  useEffect(() => {
    if (said) AccessibilityInfo.announceForAccessibilityWithOptions(said, { queue: true });
  }, [said]);

  const choose = (row: PaletteRow) => {
    storage.setItem(
      PALETTE_RECENT_KEY,
      JSON.stringify(
        addPaletteRecent(
          readPaletteRecents(storage.getItem(PALETTE_RECENT_KEY)),
          paletteVisit(row),
        ),
      ),
    );
    onChoose(row.target);
  };
  const first = choosable[0]?.items[0]?.entry;

  return (
    <>
      <View className="px-4 pb-2">
        <SearchField
          testID="search-field"
          label={t("palette.label")}
          placeholder={t("palette.placeholder")}
          value={query}
          onChange={setQuery}
          onSubmit={() => {
            if (typed && first) choose(first);
          }}
          autoFocus
        />
      </View>
      <ScrollView
        testID="search-results"
        accessibilityLabel={t("palette.results")}
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
      >
        {choosable.map((section) => (
          <SectionView
            key={section.section}
            section={section}
            partial={partial[section.section]}
            onRetry={() => retry(section.section)}
            onChoose={choose}
          />
        ))}
        {pending.map(({ section }) => (
          <Section key={section} section={section}>
            <Waiting text={t(`palette.loading.${paletteSource(section)}`)} />
          </Section>
        ))}
        {missing.map((section) => (
          <Note key={section} text={partial[section]} />
        ))}
        {nothing ? (
          <View className="items-center gap-1 px-8 py-10">
            <Text strong className="text-center">
              {t("palette.none", { query: query.trim() })}
            </Text>
            <Text size="subhead" tone="ink-2" className="text-center">
              {t("palette.noneHint")}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </>
  );
}

function Section({ section, children }: { section: PaletteSection; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <View className="px-2 pt-2">
      <Text
        size="footnote"
        tone="ink-2"
        strong
        accessibilityRole="header"
        className="px-3 pt-1 pb-1"
      >
        {t(`palette.sections.${section}`)}
      </Text>
      {children}
    </View>
  );
}

function Waiting({ text }: { text: string }) {
  const color = String(useCSSVariable("--color-ink-3"));
  return (
    <View
      accessible
      accessibilityLabel={text}
      accessibilityState={{ busy: true }}
      className="min-h-13 flex-row items-center gap-3 px-3"
    >
      <View className="size-8 items-center justify-center">
        <ActivityIndicator size="small" color={color} />
      </View>
      <Text size="footnote" tone="ink-2" className="flex-1">
        {text}
      </Text>
    </View>
  );
}

function Note({ text }: { text: string | undefined }) {
  return text ? (
    <Text size="caption" tone="ink-2" accessibilityLiveRegion="polite" className="px-5 pt-1">
      {text}
    </Text>
  ) : null;
}

function SectionView({
  section: { section, items, state },
  partial,
  onRetry,
  onChoose,
}: {
  section: PaletteViewSection;
  partial: string | undefined;
  onRetry: () => void;
  onChoose: (row: PaletteRow) => void;
}) {
  const { t } = useTranslation();
  return (
    <Section section={section}>
      {items.map((item) => (
        <Result key={item.entry.id} item={item} onPress={() => onChoose(item.entry)} />
      ))}
      {state === "failed" ? (
        <Pressable
          testID={`search-retry-${section}`}
          accessibilityLabel={t(`palette.failed.${paletteSource(section)}`)}
          onPress={onRetry}
          className="min-h-13 flex-row items-center gap-3 rounded-2xl px-3 py-1.5"
        >
          <View className="size-8 items-center justify-center rounded-lg bg-fill-2">
            <Icon icon={RotateCw} size={16} tone="danger" />
          </View>
          <Text size="footnote" tone="ink-2" className="flex-1">
            {t(`palette.failed.${paletteSource(section)}`)}
          </Text>
        </Pressable>
      ) : null}
      <Note text={partial} />
    </Section>
  );
}

function Result({ item, onPress }: { item: Ranked<PaletteRow>; onPress: () => void }) {
  const { t } = useTranslation();
  const { entry } = item;
  const { passage, machine } = entry;
  const by = passage?.from === "you" ? `${t("palette.you")}: ` : "";
  return (
    <Pressable
      testID={`result-${entry.id}`}
      accessibilityState={{ selected: entry.current === true }}
      accessibilityLabel={[
        entry.title,
        passage?.chat,
        machine?.label,
        passage ? by + passage.parts.map((part) => part.text).join("") : entry.subtitle,
        machine?.status,
        entry.time,
        entry.current ? t("palette.inUse") : null,
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={onPress}
      className="min-h-13 flex-row items-center gap-3 rounded-2xl px-3 py-1.5"
    >
      <Lead entry={entry} />
      <View className="flex-1">
        <View className="flex-row items-center gap-2">
          {entry.iconMask ? <AppIcon mask={entry.iconMask} size={16} /> : null}
          <Text size="subhead" numberOfLines={1} className="flex-1">
            {markedPieces(entry.title, item.marks).map((piece, index) => (
              <Text key={index} size="subhead" strong={piece.match}>
                {piece.text}
              </Text>
            ))}
            {passage ? (
              <Text size="subhead" tone="ink-2">
                {` · ${passage.chat}`}
              </Text>
            ) : null}
          </Text>
          {entry.time ? (
            <Text size="caption" tone="ink-2" className="tabular-nums">
              {entry.time}
            </Text>
          ) : null}
        </View>
        <MachineLabel machine={machine} />
        {passage ? (
          <Text size="footnote" tone="ink-2" numberOfLines={2}>
            {by}
            {passage.parts.map((part, index) =>
              part.match ? (
                <Text key={index} size="footnote" strong>
                  {part.text}
                </Text>
              ) : (
                part.text
              ),
            )}
          </Text>
        ) : entry.subtitle ? (
          <Text size="footnote" tone="ink-2" numberOfLines={1}>
            {entry.subtitle}
          </Text>
        ) : null}
        <MachineStatus machine={machine} />
      </View>
      {entry.current ? <Icon icon={Check} /> : null}
    </Pressable>
  );
}

function Lead({ entry: { lead, target } }: { entry: PaletteRow }) {
  if (lead.kind === "face")
    return <BotFace botId={lead.botId} hue={lead.hue} size={32} state={lead.state} still />;
  return (
    <View className="size-8 items-center justify-center rounded-lg bg-fill-1">
      <Icon icon={paletteIcon(target)} size={16} tone={lead.hue === null ? "ink-2" : "ink"} />
    </View>
  );
}
