import {
  AVATAR_BOX,
  type AvatarExpression,
  type AvatarLook,
  headPaint,
  type StillEyes,
  stillFace,
  wornLook,
} from "@novogent/avatar";
import { type BotFaceState, botHue } from "@novogent/tokens";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Image, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import Svg, { Circle, G, Mask, Path, Rect } from "react-native-svg";
import { WebView } from "react-native-webview";

import { facePage } from "../face-page";
import { usePaintedFace } from "./face-painter";

/** From this size a face is live; smaller ones hold a pose, because each live one is a web view. */
const LIVE_FROM = 64;
/** From this size the face can be touched. */
const NEAR_FROM = 96;
/** How often a live face hears the voice's level; each time is a message to its page. */
const LEVEL_MS = 80;
/**
 * The room around the face for its antenna and its movement, as a share of its size. A small one
 * stands in a bar right under the clock, where iOS draws a line over the part of a web view that
 * reaches behind it.
 */
const roomOf = (size: number) => size * (size < LIVE_FROM ? 1 / 6 : 0.25);

const STILL_EYES: Partial<Record<BotFaceState, StillEyes>> = {
  done: "happy",
  error: "worried",
  offline: "closed",
};

const PAGE = facePage(`
const face = new NgAvatar.AvatarElement();
face.addEventListener("face-shown", () => say("shown"), { once: true });
window.show = ({ look, state, size, still, muted }) => {
  face.setAttribute("motion", still ? "reduce" : "full");
  face.wear(look);
  face.setAttribute("size", size);
  face.style.filter = muted;
  if (!face.isConnected) document.body.append(face);
  face.enter(state);
};
say("ready");
`);

const muted = (state: BotFaceState) =>
  state === "offline" ? "grayscale(1) opacity(0.75)" : state === "error" ? "saturate(0.5)" : "none";

export interface BotFaceProps {
  botId: string;
  size: number;
  look: AvatarLook;
  state?: BotFaceState;
  hue?: number | null;
  /** The picture the Bot wears instead of its drawing, with what its request carries. */
  image?: { uri: string; headers?: Record<string, string> } | null;
  /** Its name, with its state, when nothing beside the face says them; otherwise it is decoration. */
  label?: string;
  /** The one face its screen is about: live whatever its size. */
  featured?: boolean;
  /** Holds one pose at any size. */
  still?: boolean;
  /** One expression to play over the state; a new object plays it again. */
  playing?: { expression: AvatarExpression } | null;
  /** The voice's level now, 0 to 1, which a live face moves with while it listens or speaks. */
  level?: () => number;
}

/**
 * A Bot's face: its look in its state, or the picture it wears. Small faces are drawings. A large
 * one, or the one its screen is about, is the engine the web app uses, in a web view that takes the
 * drawing's place once it shows.
 */
export function BotFace({
  botId,
  size,
  look,
  state = "idle",
  hue,
  image = null,
  label,
  featured = false,
  still = false,
  playing = null,
  level,
}: BotFaceProps) {
  const [broken, setBroken] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const own = botHue(botId, hue);
  const pictured = image !== null && image.uri !== broken;
  const live = !pictured && !still && (featured || size >= LIVE_FROM);
  return (
    <View
      style={{ width: size, height: size }}
      {...(label
        ? { accessible: true, accessibilityRole: "image", accessibilityLabel: label }
        : { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" })}
    >
      {pictured ? (
        <Image
          source={image}
          onError={() => setBroken(image.uri)}
          className={`size-full rounded-full bg-fill-2 ${state === "offline" ? "opacity-60" : ""}`}
        />
      ) : (
        <>
          {live && shown ? null : <Resting look={look} hue={own} size={size} state={state} />}
          {live ? (
            <Live
              look={look}
              hue={own}
              size={size}
              state={state}
              playing={playing}
              level={level}
              onShown={setShown}
            />
          ) : null}
        </>
      )}
    </View>
  );
}

/** A face that holds still: the picture of its skin once that is painted, its drawing until then. */
function Resting(props: { look: AvatarLook; hue: number; size: number; state: BotFaceState }) {
  const { look, size, state } = props;
  const uri = usePaintedFace(look, state === "offline");
  if (!uri) return <Drawn {...props} />;
  // The picture reaches past the face on every side, for the antenna.
  const room = size / 12;
  return (
    <Image
      source={{ uri }}
      style={{
        position: "absolute",
        top: -room,
        left: -room,
        width: size + room * 2,
        height: size + room * 2,
        opacity: state === "offline" ? 0.5 : 1,
      }}
    />
  );
}

function Drawn({
  look,
  hue,
  size,
  state,
}: {
  look: AvatarLook;
  hue: number;
  size: number;
  state: BotFaceState;
}) {
  const id = useId().replace(/\W/g, "");
  const face = stillFace(look, STILL_EYES[state] ?? "open");
  const paint = headPaint(look.color, hue);
  const head = look.color ?? paint.head;
  const seeThrough = look.eyeColor === "transparent";
  const eyes = (fill: string) => (
    <G transform={face.eyesTransform} fill={fill}>
      {face.eyes.map((eye) => (
        <Path key={eye.transform} d={eye.d} transform={eye.transform} />
      ))}
    </G>
  );
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${AVATAR_BOX} ${AVATAR_BOX}`}
      style={{ overflow: "visible", opacity: state === "offline" ? 0.5 : 1 }}
    >
      {seeThrough ? (
        <Mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width={AVATAR_BOX} height={AVATAR_BOX}>
          <Rect width={AVATAR_BOX} height={AVATAR_BOX} fill="white" />
          {eyes("black")}
        </Mask>
      ) : null}
      <G mask={seeThrough ? `url(#${id})` : undefined}>
        <Path d={face.head} transform={face.headTransform} fill={head} />
      </G>
      {face.antenna ? (
        <Circle cx={face.antenna.x} cy={face.antenna.y} r={face.antenna.r} fill={head} />
      ) : null}
      {seeThrough ? null : eyes(look.eyeColor ?? paint.eyes)}
    </Svg>
  );
}

function Live({
  look,
  hue,
  size,
  state,
  playing,
  level,
  onShown,
}: {
  look: AvatarLook;
  hue: number;
  size: number;
  state: BotFaceState;
  playing: { expression: AvatarExpression } | null;
  level: (() => number) | undefined;
  onShown: (shown: boolean) => void;
}) {
  const view = useRef<WebView<object>>(null);
  const [ready, setReady] = useState(false);
  const reduced = useReducedMotion();
  const near = size >= NEAR_FROM;
  const room = roomOf(size);
  const source = useMemo(() => ({ html: PAGE }), []);
  const asked = JSON.stringify({
    look: {
      ...wornLook(look, hue),
      voiceLook: level ? look.voiceLook : null,
      ...(near ? {} : { habits: { ...look.habits, petting: false, squeeze: false, tug: false } }),
    },
    state,
    size,
    still: reduced,
    muted: muted(state),
  });

  useEffect(() => {
    if (ready) view.current?.injectJavaScript(`show(${asked});true;`);
  }, [ready, asked]);

  useEffect(() => {
    if (ready && playing)
      view.current?.injectJavaScript(`face.express(${JSON.stringify(playing.expression)});true;`);
  }, [ready, playing]);

  useEffect(() => {
    if (!ready || !level || (state !== "listening" && state !== "speaking")) return;
    const timer = setInterval(
      () => view.current?.injectJavaScript(`face.setVoiceLevel(${level().toFixed(3)});true;`),
      LEVEL_MS,
    );
    return () => clearInterval(timer);
  }, [ready, level, state]);

  // The system may end the page of a view in the background; the drawing stands in until it is back.
  const again = () => {
    setReady(false);
    onShown(false);
    view.current?.reload();
  };

  return (
    <View
      pointerEvents={near ? "auto" : "none"}
      // The face around it has the name; the page inside is no stop of its own.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: "absolute", top: -room, bottom: -room, left: -room, right: -room }}
    >
      <WebView<object>
        ref={view}
        source={source}
        originWhitelist={["about:*"]}
        style={{ flex: 1, backgroundColor: "transparent" }}
        scrollEnabled={false}
        overScrollMode="never"
        setSupportMultipleWindows={false}
        onMessage={({ nativeEvent }) => {
          if (nativeEvent.data === "ready") setReady(true);
          if (nativeEvent.data === "shown") onShown(true);
        }}
        onContentProcessDidTerminate={again}
        onRenderProcessGone={again}
      />
    </View>
  );
}
