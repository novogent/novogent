import {
  PALETTE_PERIODS,
  withFilterDay,
  type PaletteFilter,
  type PalettePeriod,
  type RosterRow,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { FilterPills } from "@novogent/ui/components/filter-pills";
import { Select, type SelectOption } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronDown } from "lucide-react";
import { useId } from "react";

import { useBotOptions } from "@/components/bot-options";
import { DateField } from "@/components/date-field";

type Writer = "all" | "me" | "bots";
type Surface = "ground" | "card";

/**
 * Under the search field once messages were found: whose they are, which Bot's chats and when they
 * were written. Pressing the chosen writer again takes that filter off.
 */
export function FilterBar({
  filter,
  bots,
  surface,
  onChange,
}: {
  filter: PaletteFilter;
  bots: readonly RosterRow[];
  surface: Surface;
  onChange: (filter: PaletteFilter) => void;
}) {
  const { t } = useTranslation();
  const fromId = useId();
  const toId = useId();
  const options = useBotOptions(bots.map((row) => row.bot));
  return (
    <div className="shrink-0 px-4 pt-2 pb-1" data-palette-filters="">
      {/* The row scrolls, so its box reaches past the pills by the width of their focus ring. */}
      <div className="-m-1 flex gap-2 overflow-x-auto p-1 [scrollbar-width:none] compact:gap-1.5">
        <FilterPills<Writer>
          label={t("palette.filter.label")}
          value={filter.by ?? "all"}
          reset="all"
          surface={surface}
          className="flex-none"
          options={[
            { value: "me", label: t("palette.filter.me") },
            { value: "bots", label: t("palette.filter.bots") },
          ]}
          onChange={(by) => onChange({ ...filter, by: by === "all" ? null : by })}
        />
        {options.length > 1 ? (
          <PillSelect
            action="palette-bot"
            name={(value) => t("palette.filter.bot", { value })}
            value={filter.botId ?? ""}
            options={[{ value: "", label: t("palette.filter.anyBot") }, ...options]}
            chosen={filter.botId !== null}
            surface={surface}
            onChange={(botId) => onChange({ ...filter, botId: botId || null })}
          />
        ) : null}
        <PillSelect<PalettePeriod>
          action="palette-period"
          name={(value) => t("palette.filter.period", { value })}
          value={filter.period}
          options={PALETTE_PERIODS.map((value) => ({
            value,
            label: t(`palette.filter.periods.${value}`),
          }))}
          chosen={filter.period !== "any"}
          surface={surface}
          onChange={(period) => onChange({ ...filter, period })}
        />
      </div>
      {filter.period === "days" ? (
        <div className="grid grid-cols-2 gap-2 pt-2">
          {(
            [
              ["from", fromId],
              ["to", toId],
            ] as const
          ).map(([end, id]) => (
            <div key={end} className="min-w-0">
              <p id={id} className="pb-1 text-caption text-ink-2">
                {t(`palette.filter.${end}`)}
              </p>
              <DateField
                labelledBy={id}
                value={filter[end]}
                onChange={(day) => onChange(withFilterDay(filter, end, day))}
              />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** A list of choices behind a pill of the same look as the filter pills beside it. */
function PillSelect<Value extends string>({
  action,
  name,
  value,
  options,
  chosen,
  surface,
  onChange,
}: {
  action: string;
  /** Its name for a screen reader, with the choice it holds. */
  name: (value: string) => string;
  value: Value;
  options: readonly SelectOption<Value>[];
  chosen: boolean;
  surface: Surface;
  onChange: (value: Value) => void;
}) {
  const label = options.find((option) => option.value === value)?.label ?? "";
  return (
    <Select
      bare
      data-action={action}
      aria-label={name(label)}
      value={value}
      options={options}
      onValueChange={onChange}
      display={() => (
        <>
          <span className="max-w-32 truncate">{label}</span>
          <ChevronDown aria-hidden className="size-4 flex-none opacity-62" strokeWidth={2} />
        </>
      )}
      className={cn(
        "pressable h-9 w-auto flex-none gap-1 rounded-full ps-3.5 pe-2.5 text-footnote font-medium whitespace-nowrap compact:h-8.5 compact:text-subhead",
        chosen
          ? "bg-accent text-accent-ink"
          : surface === "card"
            ? "bg-fill-1 text-ink hover:bg-fill-2"
            : "bg-elevated text-ink hover:bg-elevated-hover",
      )}
    />
  );
}
