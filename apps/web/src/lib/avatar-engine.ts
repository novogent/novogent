import { toneOf, type AvatarLook, type HeadTone } from "@novogent/avatar";
import { useEffect, useState } from "react";

type Engine = typeof import("@novogent/avatar/element");

let loading: Promise<Engine> | null = null;

/** The live face's engine, loaded the first time a face needs it; a failed load is tried again. */
export function avatarEngine(): Promise<Engine> {
  loading ??= import("@novogent/avatar/element").catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

/** The engine once it is there, and whether it could not be loaded. */
export function useAvatarEngine(): { engine: Engine | null; failed: boolean } {
  const [state, setState] = useState<{ engine: Engine | null; failed: boolean }>({
    engine: null,
    failed: false,
  });
  useEffect(() => {
    let gone = false;
    avatarEngine().then(
      (engine) => {
        if (!gone) setState({ engine, failed: false });
      },
      () => {
        if (!gone) setState({ engine: null, failed: true });
      },
    );
    return () => {
      gone = true;
    };
  }, []);
  return state;
}

/** A look in a skin painted once, as the small faces show it. */
export interface PaintedFace {
  src: string;
  tone: HeadTone;
}

const painted = new Map<string, PaintedFace>();
const keyOf = (look: AvatarLook, closed: boolean) =>
  JSON.stringify([
    look.shape,
    look.tune,
    look.skin,
    look.eyeColor,
    look.eyeStyle,
    look.antenna,
    closed,
  ]);

/** The painted face if it is there already, so a list that comes back shows it in its first frame. */
export const paintedFace = (look: AvatarLook, closed: boolean): PaintedFace | null =>
  painted.get(keyOf(look, closed)) ?? null;

export async function paintFace(look: AvatarLook, closed: boolean): Promise<PaintedFace> {
  const { pictureOf, skinColor } = await avatarEngine();
  const src = await pictureOf(look, { closed });
  const color = look.skin ? skinColor(look.skin) : look.color;
  const face: PaintedFace = { src, tone: color ? toneOf(color) : "mid" };
  painted.set(keyOf(look, closed), face);
  return face;
}
