import { useEffect, useState } from "react";
import { AccessibilityInfo, Text } from "react-native";

/** Words for a screen reader alone, where the page shows by place or colour what they say. */
export function SpokenOnly({ children }: { children: string }) {
  return (
    <Text className="absolute size-px overflow-hidden text-transparent" pointerEvents="none">
      {children}
    </Text>
  );
}

/** Whether VoiceOver or TalkBack is on: what a press would show then stands open. */
export function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let here = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((now) => here && setOn(now));
    const changed = AccessibilityInfo.addEventListener("screenReaderChanged", setOn);
    return () => {
      here = false;
      changed.remove();
    };
  }, []);
  return on;
}
