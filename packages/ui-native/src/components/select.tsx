import { useTranslation } from "@novogent/i18n";
import { ChevronDown, type LucideIcon } from "lucide-react-native";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { Pressable, View } from "react-native";

import { Icon } from "./icon";
import { Row, Tile } from "./list";
import { SearchField } from "./search-field";
import { Sheet } from "./sheet";
import { Text } from "./text";

/** From this many choices the list opens with a search over it. */
const SEARCH_FROM = 8;

/** Without case and accents, so "istanbul" finds "İstanbul". */
const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ı/g, "i");

export interface Option<T extends string> {
  value: T;
  label: string;
  detail?: string;
  /** A picture before the label, such as a Bot's face. */
  art?: ReactNode;
  /** Listed but not to pick now; `detail` says why. */
  disabled?: boolean;
}

/**
 * One value from a list, which opens as a sheet with a check on the chosen one. `trigger` draws
 * another control in place of the labelled field, such as a pill.
 */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  trigger,
  testID,
}: {
  label: string;
  value: T | null;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  trigger?: (open: () => void) => ReactNode;
  testID?: string;
}) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value);
  const list = (
    <Sheet open={open} onClose={() => setOpen(false)} title={label}>
      <Choices
        options={options}
        value={value}
        onChange={(next) => {
          setOpen(false);
          onChange(next);
        }}
      />
    </Sheet>
  );
  if (trigger)
    return (
      <>
        {trigger(() => setOpen(true))}
        {list}
      </>
    );
  return (
    <View className="gap-1.5">
      <Text size="subhead" strong>
        {label}
      </Text>
      <Pressable
        testID={testID}
        accessibilityRole="combobox"
        accessibilityLabel={label}
        accessibilityValue={{ text: chosen?.label ?? placeholder }}
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        className={`min-h-control-field flex-row items-center gap-2 rounded-lg border border-field-line bg-field px-3 py-2 active:bg-field-hover ${
          disabled ? "opacity-60" : ""
        }`}
      >
        {chosen?.art}
        <Text tone={chosen ? "ink" : "ink-3"} className="flex-1">
          {chosen?.label ?? placeholder}
        </Text>
        <Icon icon={ChevronDown} size={16} tone="ink-3" />
      </Pressable>
      {list}
    </View>
  );
}

function Choices<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const wanted = plain(query.trim());
  const found = options.filter(({ label, detail }) =>
    plain(`${label} ${detail ?? ""}`).includes(wanted),
  );
  return (
    <>
      {options.length >= SEARCH_FROM ? (
        <View className="mx-5 mb-2">
          <SearchField label={t("common.search")} value={query} onChange={setQuery} />
        </View>
      ) : null}
      <View accessibilityRole="radiogroup" className="px-1">
        {found.map((option) => (
          <Row
            key={option.value}
            testID={`option-${option.value}`}
            title={option.label}
            subtitle={option.detail}
            leading={option.art}
            chosen={option.value === value}
            disabled={option.disabled}
            onPress={() => onChange(option.value)}
          />
        ))}
      </View>
      {found.length === 0 ? (
        <Text size="subhead" tone="ink-2" accessibilityLiveRegion="polite" className="px-5 py-4">
          {t("common.noMatch", { query: query.trim() })}
        </Text>
      ) : null}
    </>
  );
}

export interface MenuAction {
  label: string;
  icon?: LucideIcon;
  danger?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

/**
 * The actions of one thing, opened by its "…" button or a held finger. A press closes it, and the
 * action runs once it has left, so it can open a sheet or a picker of its own.
 */
export function Menu({
  open,
  onClose,
  title,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  actions: readonly MenuAction[];
}) {
  const chosen = useRef<(() => void) | null>(null);
  const run = () => {
    const action = chosen.current;
    chosen.current = null;
    action?.();
  };
  const leave = useEffectEvent(run);
  // A menu taken off the page as it closes still does what was chosen.
  useEffect(() => () => leave(), []);
  return (
    <Sheet open={open} onClose={onClose} onGone={run} title={title}>
      <View accessibilityRole="menu" className="px-1">
        {actions.map(({ label, icon, danger, disabled, onPress }) => (
          <Row
            key={label}
            title={label}
            leading={icon ? <Tile icon={icon} /> : undefined}
            danger={danger}
            disabled={disabled}
            onPress={() => {
              chosen.current = onPress;
              onClose();
            }}
          />
        ))}
      </View>
    </Sheet>
  );
}
