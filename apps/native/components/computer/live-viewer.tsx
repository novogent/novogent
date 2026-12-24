import type { AvailableComputer } from "@novogent/api/schemas/computer";
import {
  KEYSYM,
  LIVE_START,
  liveLineKey,
  type LiveState,
  liveTitleKey,
  pasteInto,
  pressKey,
  typedBetween,
} from "@novogent/core";
import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { SheetToast } from "@novogent/ui-native/components/toast";
import { useOpenSheet } from "@novogent/ui-native/open-sheets";
import { getStringAsync } from "expo-clipboard";
import {
  ClipboardPaste,
  Keyboard as KeyboardIcon,
  KeyboardOff,
  Minimize2,
  X,
} from "lucide-react-native";
import { useRef, useState } from "react";
import { Image, Modal, TextInput, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BotFace } from "@/components/bot-face";

import { LiveScreen, type LiveScreenHandle } from "./live-screen";

/** What the hidden field holds before any key, so that Backspace has something to take away. */
const SEED = " ".repeat(24);
const FULL = 400;

/**
 * The Bot's computer, live and big, over everything. Watching, it shows what the Bot does; in
 * control, touches and the keyboard reach the screen, and giving it back (or closing) returns it to
 * the Bot. The action stays under the thumb, with a key for the keyboard and one for pasting.
 */
export function LiveViewer({
  botId,
  name,
  hue,
  status,
  still,
  busy,
  onTakeOver,
  onGiveBack,
  onClose,
}: {
  botId: string;
  name: string;
  hue: number;
  status: AvailableComputer;
  /** The latest still, shown until the live picture arrives. */
  still: string | null;
  busy: boolean;
  onTakeOver: () => void;
  /** Gives the computer back; the viewer closes once it is back with the Bot. */
  onGiveBack: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const insets = useSafeAreaInsets();
  const calm = useReducedMotion();
  const screen = useRef<LiveScreenHandle>(null);
  const field = useRef<TextInput>(null);
  const [live, setLive] = useState<LiveState>(LIVE_START);
  const [size, setSize] = useState(status.size);
  const [zoomed, setZoomed] = useState(false);
  const [typed, setTyped] = useState(SEED);
  const [keyboard, setKeyboard] = useState(false);
  const yours = status.control === "you";

  const press = (keysym: number) => pressKey(screen.current?.session(), keysym);
  // A change to the field is the keys that made it, which also covers autocorrect and dictation.
  const type = (text: string) => {
    for (const keysym of typedBetween(typed, text)) press(keysym);
    setTyped(text.length < SEED.length / 2 || text.length > FULL ? SEED : text);
  };
  const paste = async () => {
    const text = await getStringAsync().catch(() => "");
    const session = screen.current?.session();
    if (!text) return tell({ text: t("computer.live.nothingCopied") });
    if (session && !pasteInto(session, text))
      tell({ tone: "error", text: t("computer.live.tooLong") });
  };
  const close = () => {
    if (yours) onGiveBack();
    else onClose();
  };
  useOpenSheet(true, close);
  const line = t(liveLineKey(status, live), { name });

  return (
    <Modal
      visible
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={["portrait", "landscape"]}
      animationType={calm ? "none" : "fade"}
      onRequestClose={close}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View
          testID="live-viewer"
          accessibilityViewIsModal
          onAccessibilityEscape={close}
          style={{ paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}
          className="flex-1 bg-bg"
        >
          <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
            <View className="min-h-16 flex-row items-center gap-3 px-4">
              <BotFace
                botId={botId}
                hue={hue}
                size={34}
                state={status.control === "bot" ? "working" : "waiting"}
              />
              <View className="flex-1">
                <Text size="subhead" strong accessibilityRole="header" numberOfLines={1}>
                  {t(liveTitleKey(status), { name })}
                </Text>
                <View className="flex-row items-center gap-1.5">
                  {live.phase === "live" && status.control === "bot" ? (
                    <View className="size-1.5 rounded-full bg-success" />
                  ) : null}
                  <Text
                    testID="live-line"
                    size="caption"
                    tone="ink-2"
                    numberOfLines={1}
                    accessibilityLiveRegion="polite"
                    className="shrink"
                  >
                    {line}
                  </Text>
                </View>
              </View>
              {zoomed ? (
                <IconButton
                  testID="live-whole"
                  icon={Minimize2}
                  label={t("phone.voice.whole")}
                  variant="filled"
                  onPress={() => screen.current?.whole()}
                />
              ) : null}
              <IconButton
                testID="live-close"
                icon={X}
                label={yours ? t("computer.live.closeAndGiveBack") : t("computer.live.close")}
                variant="filled"
                onPress={close}
              />
            </View>

            {status.ask ? (
              <View className="mx-3 mb-2 rounded-2xl bg-accent-soft px-4 py-2">
                <Text size="footnote" tone="ink-2">
                  {t("computer.ask.banner", { name })}
                </Text>
                <Text size="footnote" strong numberOfLines={3}>
                  {status.ask.step}
                </Text>
              </View>
            ) : null}

            <View className="flex-1 px-3 pb-3">
              <LiveScreen
                ref={screen}
                botId={botId}
                size={size}
                yours={yours}
                label={t("computer.live.screen", { name })}
                hint={yours ? t("phone.voice.gestures") : t("phone.files.zoom")}
                onState={setLive}
                onSize={setSize}
                onZoomed={setZoomed}
              >
                {live.phase === "live" ? null : (
                  <View className="absolute inset-0 items-center justify-center px-8">
                    {still ? (
                      <Image
                        source={{ uri: still }}
                        accessible={false}
                        className="absolute inset-0 opacity-60"
                      />
                    ) : null}
                    <Text size="subhead" tone="ink-2" className="text-center">
                      {line}
                    </Text>
                  </View>
                )}
              </LiveScreen>
              {yours ? (
                <TextInput
                  ref={field}
                  testID="live-typing"
                  accessibilityLabel={t("computer.live.typeField")}
                  value={typed}
                  onChangeText={type}
                  onSubmitEditing={() => {
                    press(KEYSYM.enter);
                    setTyped(SEED);
                  }}
                  submitBehavior="submit"
                  onFocus={() => setKeyboard(true)}
                  onBlur={() => {
                    setKeyboard(false);
                    setTyped(SEED);
                  }}
                  autoCapitalize="none"
                  autoComplete="off"
                  autoCorrect={false}
                  spellCheck={false}
                  importantForAutofill="no"
                  caretHidden
                  className="absolute start-1/2 bottom-0 size-px opacity-0"
                />
              ) : null}
            </View>

            <View
              className="gap-2 px-4 pt-1"
              style={{ paddingBottom: Math.max(insets.bottom, 16) }}
            >
              {yours && !keyboard ? (
                <Text size="caption" tone="ink-2" className="text-center">
                  {t("phone.voice.gestures")}
                </Text>
              ) : null}
              <View className="flex-row items-center gap-3">
                {yours ? (
                  <>
                    <IconButton
                      testID="live-keyboard"
                      icon={keyboard ? KeyboardOff : KeyboardIcon}
                      label={
                        keyboard ? t("computer.live.hideKeyboard") : t("computer.live.keyboard")
                      }
                      variant="filled"
                      onPress={() => (keyboard ? field.current?.blur() : field.current?.focus())}
                    />
                    <IconButton
                      testID="live-paste"
                      icon={ClipboardPaste}
                      label={t("computer.live.paste")}
                      variant="filled"
                      onPress={() => void paste()}
                    />
                  </>
                ) : null}
                <View className="flex-1">
                  <Button
                    testID={yours ? "live-give-back" : "live-take-over"}
                    variant="primary"
                    size="lg"
                    disabled={!status.running}
                    busy={busy}
                    onPress={yours ? onGiveBack : onTakeOver}
                  >
                    {yours
                      ? t("computer.actions.giveBackTo", { name })
                      : status.control === "bot"
                        ? t("computer.actions.takeOver")
                        : t("computer.actions.takeOverHere")}
                  </Button>
                </View>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
        <SheetToast />
      </GestureHandlerRootView>
    </Modal>
  );
}
