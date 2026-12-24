import { ScrollView, type ScrollViewProps } from "react-native";

/**
 * Content that scrolls sideways inside a bubble, a card or a sheet, at least as wide as its place
 * and only as tall as itself. A plain sideways ScrollView grows with its column: a bubble that
 * takes its width from its content then stretches far below its last line.
 */
export function Sideways({ style, contentContainerStyle, ...props }: ScrollViewProps) {
  return (
    <ScrollView
      horizontal
      nestedScrollEnabled
      style={[{ flexGrow: 0 }, style]}
      contentContainerStyle={[{ flexGrow: 1 }, contentContainerStyle]}
      {...props}
    />
  );
}
