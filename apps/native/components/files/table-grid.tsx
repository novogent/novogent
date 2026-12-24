import { Text } from "@novogent/ui-native/components/text";
import { FlashList } from "@shopify/flash-list";
import { ScrollView, useWindowDimensions, View } from "react-native";

const CELL = 160;

function Line({
  cells,
  columns,
  head = false,
}: {
  cells: readonly string[];
  columns: number;
  head?: boolean;
}) {
  return (
    <View
      accessible
      accessibilityLabel={cells.filter(Boolean).join(", ")}
      className={`flex-row border-b border-line ${head ? "bg-fill-1" : ""}`}
    >
      {Array.from({ length: columns }, (_, column) => (
        <Text
          key={column}
          size="footnote"
          tone={head ? "ink-2" : "ink"}
          strong={head}
          numberOfLines={head ? 2 : 4}
          style={{ width: CELL }}
          className="px-2.5 py-2"
        >
          {cells[column] ?? ""}
        </Text>
      ))}
    </View>
  );
}

/**
 * Rows of a table file under a first row that stays, in a window that scrolls both ways: only the
 * rows in view are drawn.
 */
export function TableGrid({
  head,
  body,
  label,
}: {
  head: readonly string[];
  body: readonly (readonly string[])[];
  label: string;
}) {
  const { height } = useWindowDimensions();
  const columns = Math.max(head.length, ...body.slice(0, 50).map((row) => row.length), 1);
  return (
    <View
      testID="table"
      accessibilityLabel={label}
      style={{ height: Math.min(height * 0.65, 640) }}
      className="overflow-hidden rounded-xl bg-elevated shadow-card"
    >
      <ScrollView horizontal nestedScrollEnabled>
        <View style={{ width: columns * CELL }}>
          <Line cells={head} columns={columns} head />
          <View className="flex-1">
            <FlashList
              data={body}
              nestedScrollEnabled
              keyExtractor={(_, index) => String(index)}
              renderItem={({ item }) => <Line cells={item} columns={columns} />}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
