import type { BotAvatar } from "@novogent/api/schemas/bots";
import {
  defaultAvatar,
  drawAvatar,
  type AvatarDrawing,
  type Expression,
  type Layer,
  type Shape,
} from "@novogent/avatar";
import {
  avatarPaints,
  botHue,
  type AvatarPaints,
  type BotFaceState,
  type PaintTone,
} from "@novogent/tokens";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";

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
const LIVE_FROM = 24;
/** From this size the eyes follow the pointer: the faces a person sits across from. */
const FOLLOW_FROM = 96;

/** The states that change the eyes themselves; the others move them (bot-face.css). */
const EXPRESSIONS: Partial<Record<BotFaceState, Expression>> = {
  working: "intent",
  done: "happy",
  error: "worried",
  offline: "closed",
};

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
}

/**
 * A Bot's face (.agents/skills/novogent/references/web-ui/design-bot-face.md): its avatar in its own
 * colour or its hue, posed by its state, or the picture it wears, with a state ring from 24 px
 * (a drawn face shows its work with its eyes; a picture, which has none, with the ring).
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
}: BotFaceProps) {
  const known = useContext(BotLooks).get(botId);
  const avatar = look ?? known?.avatar ?? defaultAvatar(botId);
  const picture = image !== undefined ? image : look ? null : (known?.image ?? null);
  // A picture that does not load (taken off in another app, a server that cannot reach Hermes)
  // gives the drawing back rather than an empty circle.
  const [broken, setBroken] = useState<string | null>(null);
  const wearsPicture = picture !== null && picture !== broken;
  const h = botHue(botId, hue);
  const drawing = drawAvatar(avatar, EXPRESSIONS[state] ?? "open");
  const paints = useMemo(() => avatarPaints(avatar.color, h, state), [avatar.color, h, state]);
  const small = size < LIVE_FROM;
  const pose = still || small;
  const follow = !pose && size >= FOLLOW_FROM && !wearsPicture;
  const clip = `ng-face-${useId().replace(/[^\w-]/g, "")}`;
  const art = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const element = art.current;
    if (!follow || !element || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const toward = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = element.getBoundingClientRect();
        const reach = Math.max(240, box.width * 3);
        const along = (offset: number) => Math.max(-1, Math.min(1, offset / reach));
        const x = along(event.clientX - (box.left + box.width / 2));
        const y = along(event.clientY - (box.top + box.height / 2));
        element.style.setProperty("--look-x", (x * 2.6).toFixed(2));
        element.style.setProperty("--look-y", (y * 2).toFixed(2));
      });
    };
    window.addEventListener("pointermove", toward, { passive: true });
    return () => {
      window.removeEventListener("pointermove", toward);
      cancelAnimationFrame(frame);
      element.style.removeProperty("--look-x");
      element.style.removeProperty("--look-y");
    };
  }, [follow]);

  return (
    <span
      className={`ng-face${className ? ` ${className}` : ""}`}
      data-state={state}
      data-picture={wearsPicture ? true : undefined}
      data-body={wearsPicture ? undefined : avatar.body}
      data-eyes={wearsPicture ? undefined : avatar.eyes}
      data-head={wearsPicture ? undefined : (avatar.head ?? undefined)}
      data-face={wearsPicture ? undefined : (avatar.face ?? undefined)}
      data-neck={wearsPicture ? undefined : (avatar.neck ?? undefined)}
      data-live={pose ? undefined : true}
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
        <Drawing art={art} clip={clip} drawing={drawing} paints={paints} />
      )}
      {small ? null : (
        <svg viewBox="0 0 100 100" className="ng-face-ring-layer">
          <circle
            className="ng-face-ring"
            cx="50"
            cy="50"
            r="48"
            fill="none"
            strokeWidth="2.5"
            pathLength={100}
          />
        </svg>
      )}
    </span>
  );
}

/** The drawn face: the body and its parts back to front, with the eyes and brows between them. */
function Drawing({
  art,
  clip,
  drawing,
  paints,
}: {
  art: RefObject<SVGSVGElement | null>;
  clip: string;
  drawing: AvatarDrawing;
  paints: AvatarPaints;
}) {
  return (
    <svg ref={art} viewBox="0 0 100 100" className="ng-face-art">
      <defs>
        <clipPath id={clip}>
          <path d={drawing.body} />
        </clipPath>
      </defs>
      <g className="ng-face-figure">
        {drawing.back.map((layer, index) => (
          <Placed key={index} layer={layer} paints={paints} clip={clip} />
        ))}
        <path d={drawing.body} fill={paints.fill.body} className={edgeOf(paints.tone.body)} />
        <g className="ng-face-look">
          <g className="ng-face-gaze">
            {drawing.eyes.map((eye, index) => (
              <g key={index} className="ng-face-eye">
                {eye.map((shape, at) => (
                  <Drawn key={at} shape={shape} paints={paints} />
                ))}
              </g>
            ))}
            {drawing.brows.length ? (
              <g className="ng-face-brows">
                {drawing.brows.map((shape, index) => (
                  <Drawn key={index} shape={shape} paints={paints} />
                ))}
              </g>
            ) : null}
          </g>
        </g>
        {drawing.front.map((layer, index) => (
          <Placed key={index} layer={layer} paints={paints} clip={clip} />
        ))}
      </g>
    </svg>
  );
}

const edgeOf = (tone: PaintTone) =>
  tone === "light" ? "ng-face-edge-light" : tone === "dark" ? "ng-face-edge-dark" : undefined;

function Placed({ layer, paints, clip }: { layer: Layer; paints: AvatarPaints; clip: string }) {
  return (
    <g clipPath={layer.clip ? `url(#${clip})` : undefined}>
      <g transform={layer.transform}>
        {layer.shapes.map((shape, index) => (
          <Drawn key={index} shape={shape} paints={paints} />
        ))}
      </g>
    </g>
  );
}

function Drawn({ shape, paints }: { shape: Shape; paints: AvatarPaints }) {
  return (
    <path
      d={shape.d}
      fill={shape.fill ? paints.fill[shape.fill] : "none"}
      stroke={shape.stroke ? paints.fill[shape.stroke] : undefined}
      strokeWidth={shape.width}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={shape.opacity}
      className={shape.edge && shape.fill ? edgeOf(paints.tone[shape.fill]) : undefined}
    />
  );
}
