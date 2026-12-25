import { useTranslation } from "@novogent/i18n";
import Papa from "papaparse";
import { useMemo } from "react";

import type { FileMarks } from "@/components/marks/marking";

import { TableGrid } from "./table-grid";

/** A table file (CSV or TSV) as rows that scroll in a window. */
export default function CsvReader({
  text,
  name,
  marks,
}: {
  text: string;
  name: string;
  marks: FileMarks | null;
}) {
  const { t } = useTranslation();
  // Empty lines are left out, and each row keeps its number in the file, which a comment names.
  const { head, body, rows } = useMemo(() => {
    const kept = Papa.parse<string[]>(text)
      .data.map((cells, row) => ({ cells, row }))
      .filter(({ cells }) => cells.length > 1 || cells[0]);
    const [first = [], ...rest] = kept.map(({ cells }) => cells);
    return { head: first, body: rest, rows: kept.map(({ row }) => row) };
  }, [text]);
  return (
    <div className="flex flex-col gap-2">
      <TableGrid head={head} body={body} rows={rows} kind="csv" label={name} marks={marks} />
      <p className="text-caption text-ink-3 tabular-nums compact:text-footnote">
        {t("files.view.rows", { count: body.length })}
      </p>
    </div>
  );
}
