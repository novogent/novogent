import { dateFormat } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import readXlsxFile, { type CellValue } from "read-excel-file/browser";
import { useEffect, useMemo, useState } from "react";

import { ListSkeleton } from "@/components/states";

import { TableGrid } from "./table-grid";

interface SheetRows {
  name: string;
  rows: string[][];
}

/** A cell as a spreadsheet shows it: dates and times as written there, numbers without grouping. */
function useCellText(): (value: CellValue | null) => string {
  const { t, i18n } = useTranslation();
  return useMemo(() => {
    const numbers = new Intl.NumberFormat(i18n.language, {
      useGrouping: false,
      maximumFractionDigits: 10,
    });
    // The file stores a wall-clock time, which the reader hands over as that time in UTC.
    const day = dateFormat(i18n.language, { dateStyle: "medium", timeZone: "UTC" });
    const moment = dateFormat(i18n.language, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "UTC",
    });
    return (value) => {
      if (value === null) return "";
      if (typeof value === "string") return value;
      if (typeof value === "number") return numbers.format(value);
      if (typeof value === "boolean")
        return value ? t("files.view.cellTrue") : t("files.view.cellFalse");
      if (value instanceof Date)
        return value.getUTCHours() || value.getUTCMinutes() || value.getUTCSeconds()
          ? moment.format(value)
          : day.format(value);
      return String(value);
    };
  }, [i18n.language, t]);
}

/** A workbook (.xlsx), one sheet at a time, its rows scrolled in a window. */
export default function XlsxReader({
  bytes,
  name,
  onError,
}: {
  bytes: ArrayBuffer;
  name: string;
  onError: () => void;
}) {
  const { t } = useTranslation();
  const cellText = useCellText();
  const [sheets, setSheets] = useState<SheetRows[] | null>(null);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    let live = true;
    readXlsxFile(bytes.slice(0)).then(
      (read) => {
        if (!live) return;
        setSheets(
          read.map((sheet) => ({
            name: sheet.sheet,
            rows: sheet.data.map((row) => row.map(cellText)),
          })),
        );
        setShown(0);
      },
      () => live && onError(),
    );
    return () => {
      live = false;
    };
  }, [bytes, cellText, onError]);

  if (!sheets) return <ListSkeleton label={t("common.loading")} rows={6} />;
  const sheet = sheets[shown] ?? sheets[0];
  const [head = [], ...body] = sheet?.rows ?? [];
  return (
    <div data-xlsx className="flex flex-col gap-2">
      {sheets.length > 1 ? (
        <div
          role="group"
          aria-label={t("files.view.sheets")}
          className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1"
        >
          {sheets.map((each, index) => (
            <button
              key={`${index}:${each.name}`}
              type="button"
              data-xlsx-sheet={each.name}
              aria-pressed={index === shown}
              onClick={() => setShown(index)}
              className={cn(
                "pressable flex h-7.5 flex-none items-center gap-1 rounded-full px-2.75 text-caption font-medium pointer-coarse:h-9 compact:text-footnote",
                index === shown
                  ? "bg-accent text-accent-ink"
                  : "bg-fill-1 text-ink hover:bg-fill-2",
              )}
            >
              {each.name}
              <span className="tabular-nums opacity-70">{Math.max(each.rows.length - 1, 0)}</span>
            </button>
          ))}
        </div>
      ) : null}
      <TableGrid
        key={shown}
        head={head}
        body={body}
        kind="sheet"
        label={sheet ? `${name}: ${sheet.name}` : name}
      />
      <p className="text-caption text-ink-3 tabular-nums compact:text-footnote">
        {t("files.view.rows", { count: body.length })}
      </p>
    </div>
  );
}
