import { useTranslation } from "@novogent/i18n";
import Papa from "papaparse";
import { useMemo } from "react";

import { TableGrid } from "./table-grid";

/** A table file (CSV or TSV) as rows that scroll in a window. */
export default function CsvReader({ text, name }: { text: string; name: string }) {
  const { t } = useTranslation();
  const rows = useMemo(() => Papa.parse<string[]>(text, { skipEmptyLines: true }).data, [text]);
  const [head = [], ...body] = rows;
  return (
    <div className="flex flex-col gap-2">
      <TableGrid head={head} body={body} kind="csv" label={name} />
      <p className="text-caption text-ink-3 tabular-nums compact:text-footnote">
        {t("files.view.rows", { count: body.length })}
      </p>
    </div>
  );
}
