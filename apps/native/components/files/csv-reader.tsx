import { useTranslation } from "@novogent/i18n";
import { Text } from "@novogent/ui-native/components/text";
import { useMemo } from "react";
import { View } from "react-native";

import { TableGrid } from "./table-grid";

const MARKS = [",", ";", "\t", "|"];

/** What stands between the cells: the mark the first line holds most of outside quotes. */
function markOf(text: string): string {
  const line =
    text
      .slice(0, 10_000)
      .split(/\r?\n/, 1)[0]
      ?.replace(/"[^"]*"/g, "") ?? "";
  const counts = MARKS.map((mark) => line.split(mark).length);
  return MARKS[counts.indexOf(Math.max(...counts))] ?? ",";
}

/**
 * A table file's rows, without its empty lines. A quoted cell may hold the mark, a line break and a
 * doubled quote. The web's parser is a package this app does not carry.
 */
function rowsOf(text: string): string[][] {
  const mark = markOf(text);
  const rows: string[][] = [];
  let row: string[] = [];
  // Where the next cell starts, past the mark a file may open with to name its encoding.
  let at = text.startsWith("\uFEFF") ? 1 : 0;
  const end = () => {
    if (row.length > 1 || row[0]) rows.push(row);
    row = [];
  };
  while (at < text.length) {
    let cell = "";
    if (text[at] === '"') {
      let from = at + 1;
      for (;;) {
        const quote = text.indexOf('"', from);
        if (quote < 0) {
          cell += text.slice(from);
          at = text.length;
          break;
        }
        cell += text.slice(from, quote);
        if (text[quote + 1] !== '"') {
          at = quote + 1;
          break;
        }
        cell += '"';
        from = quote + 2;
      }
    }
    let stop = at;
    while (stop < text.length && text[stop] !== mark && text[stop] !== "\n") stop += 1;
    cell += text.slice(at, stop).replace(/\r$/, "");
    row.push(cell);
    if (text[stop] === mark) {
      // A mark at the very end still has an empty cell after it.
      if (stop + 1 === text.length) row.push("");
    } else end();
    at = stop + 1;
  }
  if (row.length) end();
  return rows;
}

/** A table file (CSV or TSV) as rows that scroll in a window. */
export function CsvReader({ text, name }: { text: string; name: string }) {
  const { t } = useTranslation();
  const [head = [], ...body] = useMemo(() => rowsOf(text), [text]);
  return (
    <View className="gap-2">
      <TableGrid head={head} body={body} label={name} />
      <Text size="footnote" tone="ink-3" className="px-1">
        {t("files.view.rows", { count: body.length })}
      </Text>
    </View>
  );
}
