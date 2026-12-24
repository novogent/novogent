import { useWindowDimensions } from "react-native";

/**
 * Whether the person reads at one of the accessibility sizes, where words beside each other no
 * longer fit across a phone: a control then sets its parts under each other.
 */
export const useLargeText = (): boolean => useWindowDimensions().fontScale >= 1.6;
