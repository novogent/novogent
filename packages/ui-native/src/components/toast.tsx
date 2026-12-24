import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { AccessibilityInfo, View } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "./button";
import { Text } from "./text";

export interface ToastMessage {
  text: string;
  /** One press that answers the message, such as Undo. */
  action?: { label: string; onPress: () => void };
}

const Toasts = createContext<((message: ToastMessage) => void) | null>(null);

/** Shows one short message over the page; the next one takes its place. */
export function useToast(): (message: ToastMessage) => void {
  const show = useContext(Toasts);
  if (!show) throw new Error("useToast is called outside ToastProvider");
  return show;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<(ToastMessage & { id: number }) | null>(null);
  const show = useCallback((message: ToastMessage) => {
    setToast((last) => ({ ...message, id: (last?.id ?? 0) + 1 }));
    AccessibilityInfo.announceForAccessibility(message.text);
  }, []);

  useEffect(() => {
    if (!toast) return;
    // Longer with an action, so there is time to reach it.
    const timer = setTimeout(() => setToast(null), toast.action ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <Toasts.Provider value={show}>
      {children}
      {toast ? (
        <View
          pointerEvents="box-none"
          testID="toast-message"
          style={{ top: insets.top + 8 }}
          className="absolute inset-x-4 items-center"
        >
          <Animated.View
            key={toast.id}
            entering={FadeInUp.duration(280)}
            exiting={FadeOutUp.duration(220)}
            className="max-w-md flex-row items-center gap-3 rounded-2xl bg-elevated px-4 py-2 shadow-float"
          >
            <Text size="subhead" className="shrink py-1.5">
              {toast.text}
            </Text>
            {toast.action ? (
              <Button
                size="sm"
                onPress={() => {
                  toast.action?.onPress();
                  setToast(null);
                }}
              >
                {toast.action.label}
              </Button>
            ) : null}
          </Animated.View>
        </View>
      ) : null}
    </Toasts.Provider>
  );
}
