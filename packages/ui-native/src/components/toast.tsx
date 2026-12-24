import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
} from "react";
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

interface Shown {
  toast: (ToastMessage & { id: number }) | null;
  clear: () => void;
  /** The open sheets, the topmost last; the message stands on that one, or on the page. */
  sheets: readonly string[];
  /** Adds an open sheet; the result takes it out. */
  enter: (sheet: string) => () => void;
}

const Current = createContext<Shown | null>(null);

/** Shows one short message over the page; the next one takes its place. */
export function useToast(): (message: ToastMessage) => void {
  const show = useContext(Toasts);
  if (!show) throw new Error("useToast is called outside ToastProvider");
  return show;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Shown["toast"]>(null);
  const [sheets, setSheets] = useState<readonly string[]>([]);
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

  const enter = useCallback((sheet: string) => {
    setSheets((all) => [...all, sheet]);
    return () => setSheets((all) => all.filter((each) => each !== sheet));
  }, []);
  const shown = useMemo<Shown>(
    () => ({ toast, clear: () => setToast(null), sheets, enter }),
    [toast, sheets, enter],
  );

  return (
    <Toasts.Provider value={show}>
      <Current.Provider value={shown}>
        {children}
        {sheets.length === 0 ? <Message shown={shown} below={64} /> : null}
      </Current.Provider>
    </Toasts.Provider>
  );
}

/** The message inside an open sheet, which the system draws over the page and its messages. */
export function SheetToast() {
  const shown = useContext(Current);
  const id = useId();
  const enter = shown?.enter;
  useEffect(() => enter?.(id), [enter, id]);
  return shown && shown.sheets.at(-1) === id ? <Message shown={shown} below={88} /> : null;
}

/** `below` is the height of the bar with the page's or the sheet's buttons, which stay in reach. */
function Message({ shown: { toast, clear }, below }: { shown: Shown; below: number }) {
  const insets = useSafeAreaInsets();
  if (!toast) return null;
  return (
    <View
      pointerEvents="box-none"
      testID="toast-message"
      style={{ top: insets.top + below }}
      className="absolute inset-x-4 items-center"
    >
      {/* The limit stands on a box of the screen's width: on the message it would replace that width. */}
      <View pointerEvents="box-none" className="w-full max-w-md items-center">
        <Animated.View
          key={toast.id}
          entering={FadeInUp.duration(280)}
          exiting={FadeOutUp.duration(220)}
          className="max-w-full flex-row items-center gap-3 rounded-2xl bg-elevated px-4 py-2 shadow-float"
        >
          <Text size="subhead" className="shrink py-1.5">
            {toast.text}
          </Text>
          {toast.action ? (
            <Button
              size="sm"
              onPress={() => {
                toast.action?.onPress();
                clear();
              }}
            >
              {toast.action.label}
            </Button>
          ) : null}
        </Animated.View>
      </View>
    </View>
  );
}
