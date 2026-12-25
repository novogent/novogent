import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  NOT_POINTING,
  pointed,
  type PointCommand,
  type PointMove,
  type PointReport,
  type PointState,
} from "../chat/point.ts";

/** How long a part a comment names is still shown once its page has loaded. */
const SHOW_MS = 8_000;
/** How long a page has to answer before the person hears that it cannot be pointed at. */
const ANSWER_MS = 2_000;

export interface Pointing extends PointState {
  start: () => void;
  stop: () => void;
  move: (to: PointMove) => void;
  /** Brings a part a comment names into view, in a page that still has it. */
  show: (selector: string) => void;
  /** For the frame: takes what its page reports. */
  hear: (report: PointReport) => void;
  /** For the frame: how commands reach its page, until the returned call. Another page starts afresh. */
  connect: (post: (command: PointCommand) => void) => () => void;
}

/** Pointing at a part of the page one frame draws (../chat/point.ts), the same on every client. */
export function usePointing(): Pointing {
  const [state, setState] = useState<PointState>(NOT_POINTING);
  const post = useRef<((command: PointCommand) => void) | null>(null);
  const wanted = useRef<{ selector: string; until: number } | null>(null);
  const tell = useCallback((command: "on" | "off" | PointMove) => {
    post.current?.({ type: "novogent:point", do: command });
  }, []);
  const { mode } = state;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  useEffect(() => {
    if (mode !== "asking") return;
    const timer = setTimeout(() => {
      // A page that answers later must not keep its presses held.
      tell("off");
      setState({ mode: "silent", part: null });
    }, ANSWER_MS);
    return () => clearTimeout(timer);
  }, [mode, tell]);
  const start = useCallback(() => {
    setState({ mode: "asking", part: null });
    tell("on");
  }, [tell]);
  const stop = useCallback(() => {
    tell("off");
    setState(NOT_POINTING);
  }, [tell]);
  const show = useCallback((selector: string) => {
    wanted.current = { selector, until: Date.now() + SHOW_MS };
    post.current?.({ type: "novogent:point", do: "show", selector });
  }, []);
  const hear = useCallback((report: PointReport) => setState((now) => pointed(now, report)), []);
  const connect = useCallback((next: (command: PointCommand) => void) => {
    post.current = next;
    // The person may have pressed while the page was still loading, when nothing could reach it.
    if (modeRef.current === "asking") next({ type: "novogent:point", do: "on" });
    else {
      setState(NOT_POINTING);
      // The page of a comment may load only once the person asked for its place.
      if (wanted.current && wanted.current.until > Date.now())
        next({ type: "novogent:point", do: "show", selector: wanted.current.selector });
    }
    return () => {
      if (post.current === next) post.current = null;
    };
  }, []);
  return useMemo(
    () => ({ ...state, start, stop, move: tell, show, hear, connect }),
    [state, start, stop, tell, show, hear, connect],
  );
}
