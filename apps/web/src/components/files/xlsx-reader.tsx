import { cellText } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import readXlsxFile from "read-excel-file/browser";
import { useEffect, useMemo, useState } from "react";

import type { FileMarks } from "@/components/marks/marking";
import { ListSkeleton } from "@/components/states";

import { TableGrid } from "./table-grid";

interface SheetRows {
  name: string;
  rows: string[][];
}

/** A workbook (.xlsx), one sheet at a time, its rows scrolled in a window. */
export default function XlsxReader({
  bytes,
  name,
  marks,
  onError,
}: {
  bytes: ArrayBuffer;
  name: string;
  marks: FileMarks | null;
  onError: () => void;
}) {
  const { t, i18n } = useTranslation();
  const words = useMemo(
    () => cellText(i18n.language, { yes: t("files.view.cellTrue"), no: t("files.view.cellFalse") }),
    [i18n.language, t],
  );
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
            rows: sheet.data.map((row) => row.map(words)),
          })),
        );
        setShown(0);
      },
      () => live && onError(),
    );
    return () => {
      live = false;
    };
  }, [bytes, words, onError]);

  const asked = marks?.shown ?? null;
  useEffect(() => {
    const place = asked?.mark.place;
    if (place?.kind !== "cells") return;
    const index = sheets?.findIndex((each) => each.name === place.sheet) ?? -1;
    if (index >= 0) setShown(index);
  }, [asked, sheets]);

  if (!sheets) return <ListSkeleton label={t("common.loading")} rows={6} />;
  const sheet = sheets[shown] ?? sheets[0];
  const [head = [], ...body] = sheet?.rows ?? [];
  return (
    <div data-xlsx className="flex flex-col gap-2">
      {sheets.length > 1 ? (
        <div
          role="group"
          aria-label={t("files.view.sheets")}
          className="-mx-1 -mt-1 flex gap-1 overflow-x-auto p-1"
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
        marks={marks}
        sheet={sheet?.name ?? null}
      />
      <p className="text-caption text-ink-3 tabular-nums compact:text-footnote">
        {t("files.view.rows", { count: body.length })}
      </p>
    </div>
  );
}
