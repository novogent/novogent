import { useWindowDimensions } from "react-native";

/**
 * How far any words grow with the phone's text size. The largest sizes triple them, which pushes a
 * page's one field or button out of view and leaves the text larger than its heading.
 */
export const MOST_GROWTH = 2;

/** How much larger than drawn the words are now, for what is measured or sized by its text. */
export const useTextScale = (): number => Math.min(useWindowDimensions().fontScale, MOST_GROWTH);

/**
 * Whether the person reads at one of the accessibility sizes, where words beside each other no
 * longer fit across a phone: a control then sets its parts under each other.
 */
export const useLargeText = (): boolean => useWindowDimensions().fontScale >= 1.6;
