import { useNetworkState } from "expo-network";
import { useEffect, useState } from "react";
import { AppState, useWindowDimensions } from "react-native";

/** Whether the phone says it has a network. */
export const useOnline = (): boolean => useNetworkState().isConnected !== false;

/** Whether the app is in front; a chat counts as read only while it is. */
export function useInFront(): boolean {
  const [front, setFront] = useState(() => AppState.currentState !== "background");
  useEffect(() => {
    const seen = AppState.addEventListener("change", (state) => setFront(state === "active"));
    return () => seen.remove();
  }, []);
  return front;
}

/** From this width the list of Bots stands beside the open page: an iPad, or a wide half of one. */
const WIDE = 740;
/** From this width the menu beside the list names its pages. */
const ROOMY = 1100;

export const useWide = (): boolean => useWindowDimensions().width >= WIDE;
export const useRoomy = (): boolean => useWindowDimensions().width >= ROOMY;
