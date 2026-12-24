import { useTranslation } from "@novogent/i18n";
import { ChevronDown, type LucideIcon, Search } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { useCSSVariable } from "uniwind";

import { ONE_LINE } from "../one-line";
import { Icon } from "./icon";
import { Row, Tile } from "./list";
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
}

/** One value from a list, which opens as a sheet with a check on the chosen one. */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  testID,
}: {
  label: string;
  value: T | null;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
  testID?: string;
}) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value);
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
  const placeholder = useCSSVariable("--color-ink-3");
  const [query, setQuery] = useState("");
  const wanted = plain(query.trim());
  const found = options.filter(({ label, detail }) =>
    plain(`${label} ${detail ?? ""}`).includes(wanted),
  );
  return (
    <>
      {options.length >= SEARCH_FROM ? (
        <View className="mx-5 mb-2 flex-row items-center gap-2 rounded-full bg-fill-1 px-3.5">
          <Icon icon={Search} tone="ink-3" />
          <TextInput
            accessibilityLabel={t("common.search")}
            placeholder={t("common.search")}
            placeholderTextColor={String(placeholder)}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            style={ONE_LINE}
            className="min-h-control-md flex-1 font-regular text-body text-ink"
          />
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

/** The actions of one thing, opened by its "…" button or a held finger. A press closes it first. */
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
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <View accessibilityRole="menu" className="px-1">
        {actions.map(({ label, icon, danger, disabled, onPress }) => (
          <Row
            key={label}
            title={label}
            leading={icon ? <Tile icon={icon} /> : undefined}
            danger={danger}
            disabled={disabled}
            onPress={() => {
              onClose();
              onPress();
            }}
          />
        ))}
      </View>
    </Sheet>
  );
}
