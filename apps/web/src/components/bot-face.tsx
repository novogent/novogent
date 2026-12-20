import type { BotAvatar } from "@novogent/api/schemas/bots";
import {
  AVATAR_BOX,
  defaultAvatar,
  headPaint,
  sameLook,
  stillFace,
  toneOf,
  wornLook,
  type AvatarExpression,
  type AvatarLook,
  type StillEyes,
} from "@novogent/avatar";
import type { AvatarElement } from "@novogent/avatar/element";
import { botHue, type BotFaceState } from "@novogent/tokens";
import { createContext, useContext, useEffect, useId, useRef, useState } from "react";

import { avatarEngine, paintedFace, paintFace, type PaintedFace } from "@/lib/avatar-engine";
import { SERVER_URL } from "@/lib/server-url";

import "./bot-face.css";

/** A Bot's face as the roster knows it: its drawn look, and the picture it wears instead, if any. */
export interface FaceLook {
  avatar: BotAvatar;
  /** The server's address for the picture (`Bot.image`), or null while it wears the drawing. */
  image: string | null;
}

/** Each Bot's face as the roster knows it; a face given no `look` of its own reads it here. */
export const BotLooks = createContext<ReadonlyMap<string, FaceLook>>(new Map());

/** A picture address as an <img> loads it: the server's paths at the server, a local preview as is. */
const pictureSrc = (image: string) => (image.startsWith("/") ? `${SERVER_URL}${image}` : image);

/** Below this size a face holds one pose; many of them sit side by side in lists. */
const MOVES_FROM = 24;
/** From this size a face is live at rest too; a smaller one only while there is something to show. */
const LIVE_FROM = 64;
/**
 * Smaller than this nobody sees the depth. One 3D head costs at most 1.3 times a flat one and twenty
 * working at once at most 2.3 times, so lists show it only while their Bots work.
 */
const DEPTH_FROM = 40;
/** From this size the face follows the pointer and can be touched: the ones a person sits across from. */
const NEAR_FROM = 96;
/** How long a small face stays live after its moment, so the expression ends instead of stopping. */
const LINGER_MS = 4000;

const STILL_EYES: Partial<Record<BotFaceState, StillEyes>> = {
  done: "happy",
  error: "worried",
  offline: "closed",
};

/** One expression to play over the face's state; a new object plays it again. */
export interface FacePlay {
  expression: AvatarExpression;
}

export interface BotFaceProps {
  botId: string;
  size: number;
  state?: BotFaceState;
  hue?: number | null;
  /** Accessible name; when set the face is an image ("Ada, working"), otherwise it is decorative. */
  label?: string;
  className?: string;
  /**
   * Overrides the look the roster knows for this Bot (the editor's preview and its pickers). A
   * face given its own look wears that drawing unless `image` is given too.
   */
  look?: BotAvatar;
  /** Overrides the picture: a server path or a local preview address, or null for the drawing. */
  image?: string | null;
  /** Holds one pose at any size, for pickers that show many faces at once. */
  still?: boolean;
  /**
   * The one face its screen is about (a chat's header): live at rest too, whatever its size. One
   * face costs little; the faces of a list come alive only while there is something to show.
   */
  featured?: boolean;
  playing?: FacePlay | null;
  /** How loud the voice is, 0 to 1, in a call; the face moves with it in its voice colours. */
  level?: () => number;
}

/**
 * A Bot's face (.agents/skills/novogent/references/web-ui/design-bot-face.md): its look in its state,
 * or the picture it wears, and nothing around it, so it looks the same on every screen. A face is
 * drawn still in the first paint, as one painted image when it wears a skin, and a live one takes
 * its place where there is something to see.
 */
export function BotFace({
  botId,
  size,
  state = "idle",
  hue,
  label,
  className,
  look,
  image,
  still = false,
  featured = false,
  playing = null,
  level,
}: BotFaceProps) {
  const known = useContext(BotLooks).get(botId);
  const picture = image !== undefined ? image : look ? null : (known?.image ?? null);
  // A picture that does not load (taken off in another app, a server that cannot reach Hermes)
  // gives the drawing back rather than an empty circle.
  const [broken, setBroken] = useState<string | null>(null);
  const wearsPicture = picture !== null && picture !== broken;
  const h = botHue(botId, hue);
  const worn = useKept(wornLook(look ?? known?.avatar ?? defaultAvatar(botId), h));
  const moves = !still && size >= MOVES_FROM;
  const resting = state === "idle" || state === "offline";
  const live =
    useLinger(!resting || playing !== null, LINGER_MS) || size >= LIVE_FROM || featured
      ? moves && !wearsPicture
      : false;
  const [shown, setShown] = useState(false);

  return (
    <span
      className={`ng-face${className ? ` ${className}` : ""}`}
      data-state={state}
      data-picture={wearsPicture ? true : undefined}
      data-shape={wearsPicture ? undefined : worn.shape}
      data-skin={wearsPicture ? undefined : (worn.skin ?? undefined)}
      data-moves={moves ? true : undefined}
      data-live={live && shown ? true : undefined}
      style={{ width: size, height: size }}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {wearsPicture ? (
        <img
          src={pictureSrc(picture)}
          alt=""
          draggable={false}
          decoding="async"
          className="ng-face-picture"
          onError={() => setBroken(picture)}
        />
      ) : (
        <>
          {live && shown ? null : worn.skin ? (
            <Painted look={worn} hue={h} state={state} moves={moves} live={live} />
          ) : (
            <Drawn look={worn} hue={h} state={state} />
          )}
          {live ? (
            <Live
              look={worn}
              state={state}
              size={size}
              playing={playing}
              level={level}
              onShown={setShown}
            />
          ) : null}
        </>
      )}
    </span>
  );
}

/** The look, the same object until something in it changes, so effects follow the look itself. */
function useKept(look: AvatarLook): AvatarLook {
  const kept = useRef(look);
  if (!sameLook(kept.current, look)) kept.current = look;
  return kept.current;
}

/** `on`, and for `ms` after it turned off. */
function useLinger(on: boolean, ms: number): boolean {
  const [lingers, setLingers] = useState(on);
  useEffect(() => {
    if (on) {
      setLingers(true);
      return;
    }
    const timer = setTimeout(() => setLingers(false), ms);
    return () => clearTimeout(timer);
  }, [on, ms]);
  return on || lingers;
}

/** The face at rest as a drawing: the head in its colour, its eyes and its antenna. */
function Drawn({
  look,
  hue,
  state,
  late = false,
}: {
  look: AvatarLook;
  hue: number;
  state: BotFaceState;
  /** Stands in for a skin that is still loading, and shows only when that takes a while. */
  late?: boolean;
}) {
  const id = `ng-face-${useId().replace(/[^\w-]/g, "")}`;
  const face = stillFace(look, STILL_EYES[state] ?? "open");
  const own = headPaint(look.color, hue);
  const head = look.color ?? own.head;
  const seeThrough = look.eyeColor === "transparent";
  const eyes = (fill: string) => (
    <g transform={face.eyesTransform} fill={fill}>
      {face.eyes.map((eye, index) => (
        <g key={index} className="ng-face-eye">
          <path d={eye.d} transform={eye.transform} />
        </g>
      ))}
    </g>
  );
  return (
    <svg
      viewBox={`0 0 ${AVATAR_BOX} ${AVATAR_BOX}`}
      className={`ng-face-art${late ? " ng-face-late" : ""}`}
      data-tone={toneOf(head)}
    >
      {seeThrough ? (
        <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width={AVATAR_BOX} height={AVATAR_BOX}>
          <rect width={AVATAR_BOX} height={AVATAR_BOX} fill="white" />
          {eyes("black")}
        </mask>
      ) : null}
      <g className="ng-face-figure">
        <g mask={seeThrough ? `url(#${id})` : undefined}>
          <path d={face.head} transform={face.headTransform} fill={head} />
        </g>
        {face.antenna ? (
          <circle cx={face.antenna.x} cy={face.antenna.y} r={face.antenna.r} fill={head} />
        ) : null}
        {seeThrough ? null : eyes(look.eyeColor ?? own.eyes)}
      </g>
    </svg>
  );
}

/** A look in a skin at rest: one image of it, and one with its eyes closed to blink with. */
function Painted({
  look,
  hue,
  state,
  moves,
  live,
}: {
  look: AvatarLook;
  hue: number;
  state: BotFaceState;
  moves: boolean;
  /** A live face is on its way; only an image that is there already is worth showing before it. */
  live: boolean;
}) {
  const asleep = state === "offline";
  const face = usePainted(look, asleep, !live);
  const blink = usePainted(look, true, !live && moves && !asleep);
  if (!face) return <Drawn look={look} hue={hue} state={state} late />;
  return (
    <span className="ng-face-art" data-tone={face.tone}>
      <span className="ng-face-figure">
        <img src={face.src} alt="" draggable={false} className="ng-face-painted" />
        {blink && moves && !asleep ? (
          <img
            src={blink.src}
            alt=""
            draggable={false}
            className="ng-face-painted ng-face-blink-over"
          />
        ) : null}
      </span>
    </span>
  );
}

function usePainted(look: AvatarLook, closed: boolean, wanted: boolean): PaintedFace | null {
  const [, setArrived] = useState(0);
  const face = paintedFace(look, closed);
  const missing = wanted && !face;
  useEffect(() => {
    if (!missing) return;
    let gone = false;
    // Without the engine the drawing stays, which is the same Bot in its plain colour.
    paintFace(look, closed).then(
      () => {
        if (!gone) setArrived((count) => count + 1);
      },
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [missing, look, closed]);
  return face;
}

/** The live face: it moves through the Bot's moments, and near ones follow the pointer and a hand. */
function Live({
  look,
  state,
  size,
  playing,
  level,
  onShown,
}: {
  look: AvatarLook;
  state: BotFaceState;
  size: number;
  playing: FacePlay | null;
  level: (() => number) | undefined;
  onShown: (shown: boolean) => void;
}) {
  const host = useRef<HTMLSpanElement>(null);
  const [face, setFace] = useState<AvatarElement | null>(null);
  const near = size >= NEAR_FROM;
  const dressed: AvatarLook = {
    ...look,
    view: size >= DEPTH_FROM ? look.view : "2d",
    voiceLook: level ? look.voiceLook : null,
    habits: near
      ? look.habits
      : {
          ...look.habits,
          followPointer: false,
          petting: false,
          squeeze: false,
          tug: false,
          sleepAfter: 0,
        },
  };
  const latest = useRef({ dressed, state, onShown });
  latest.current = { dressed, state, onShown };

  useEffect(() => {
    let made: AvatarElement | null = null;
    let gone = false;
    const show = () => latest.current.onShown(true);
    avatarEngine().then(
      ({ AvatarElement: Face }) => {
        if (gone) return;
        made = new Face();
        // A swipe that starts on the face still scrolls the page.
        made.style.touchAction = "pan-y pinch-zoom";
        made.addEventListener("face-shown", show, { once: true });
        made.wear(latest.current.dressed);
        host.current?.append(made);
        setFace(made);
      },
      () => {},
    );
    return () => {
      gone = true;
      made?.remove();
      latest.current.onShown(false);
    };
  }, []);

  useEffect(() => {
    face?.wear(latest.current.dressed);
  }, [face, look, size, level]);

  useEffect(() => {
    face?.enter(state);
  }, [face, state]);

  useEffect(() => {
    if (playing) face?.express(playing.expression);
  }, [face, playing]);

  useEffect(() => {
    if (!face || !level || (state !== "listening" && state !== "speaking")) return;
    let frame = 0;
    const tick = () => {
      face.setVoiceLevel(level());
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [face, level, state]);

  return (
    <span
      ref={host}
      className="ng-face-art ng-face-host"
      data-near={near ? true : undefined}
      data-tone={look.skin ? paintedFace(look, false)?.tone : toneOf(look.color ?? "")}
    />
  );
}
