import { PREVIEW_PROMPT_MAX } from "@novogent/api/schemas/chat";
import type { PageFindings } from "@novogent/api/schemas/pages";
import {
  frameAck,
  frameFonts,
  pageDocument,
  readFrameMessage,
  type FrameAck,
  type FrameTheme,
} from "@novogent/core";
import { pageFonts } from "@novogent/tokens/page";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { isPressedIn } from "@/components/apps/pressed";
import { pageFontFaces } from "@/lib/page-fonts";
import { useFrameLocale } from "@/lib/page-frame";

/** Everything a Bot's page may do: run scripts, load from the web, submit, open links, save files. */
const PAGE_SANDBOX =
  "allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals";
/** A page drawn only to be measured opens nothing and asks nothing. */
const UNSEEN_SANDBOX = "allow-scripts";
/**
 * What keeps a page to what it holds: nothing loads, connects or submits outside it. It stands
 * before the page's own first tag, so no script of the page runs without it.
 */
const OFFLINE =
  `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'unsafe-inline' ` +
  `'unsafe-eval' 'wasm-unsafe-eval' data: blob:; connect-src data: blob:; frame-src 'none'; ` +
  `object-src 'none'; form-action 'none'; base-uri 'none'">`;
/** Hermes lets a widget send one prompt a second. */
const SEND_GAP_MS = 1000;

/** Hands a page's prompt to its Bot as a turn with no message of the person shown. */
export type FrameSend = (prompt: string) => Promise<void>;

/** A random name for a frame. `crypto.randomUUID` is missing on a plain-http address. */
const randomToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

/**
 * A page a Bot wrote, drawn live in a closed frame that never gets this app's origin (ADR-025), and
 * the bridge between the two: it hands the page its fonts and carries the page's height, its
 * prompts and its faults out. Without `onSend`, or without a press inside it just before them,
 * the page's prompts answer undelivered.
 */
export function PageFrame({
  page,
  css,
  theme,
  title,
  surface,
  data = null,
  onSend = null,
  onHeight,
  onFindings,
  unseen = false,
  offline = false,
  className,
  style,
  marker,
}: {
  page: string;
  /** The page's Tailwind classes and icons, as the server compiled them. */
  css: string;
  theme: FrameTheme;
  /** The frame's accessible name. */
  title: string;
  surface: "card" | "page";
  data?: unknown;
  onSend?: FrameSend | null;
  onHeight?: (height: number) => void;
  onFindings?: (findings: PageFindings) => void;
  /** Drawn out of the person's sight, to be measured for its Bot. */
  unseen?: boolean;
  /** The page gets no network: it draws somebody's data and was not written by who reads it. */
  offline?: boolean;
  className: string;
  style?: CSSProperties;
  marker?: { "data-html": boolean };
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [token] = useState(randomToken);
  const locale = useFrameLocale();
  const lastSend = useRef(0);
  const checks = onFindings !== undefined;

  useEffect(() => {
    // The frame's origin is opaque, so a message can only be addressed to "*"; none carries data of
    // the company's.
    const post = (message: unknown) => frame.current?.contentWindow?.postMessage(message, "*");
    const reply = (id: number, ack: FrameAck) => post(frameAck(token, id, ack));
    const deliver = async (id: number, prompt: string) => {
      if (!onSend || !(await isPressedIn(frame.current)))
        return reply(id, { ok: false, error: "undelivered" });
      if (!prompt) return reply(id, { ok: false, error: "invalid" });
      if (prompt.length > PREVIEW_PROMPT_MAX)
        return reply(id, { ok: false, error: "too_long", maxLength: PREVIEW_PROMPT_MAX });
      const wait = lastSend.current + SEND_GAP_MS - Date.now();
      if (wait > 0) return reply(id, { ok: false, error: "throttled", retryAfterMs: wait });
      lastSend.current = Date.now();
      onSend(prompt).then(
        () => reply(id, { ok: true }),
        () => reply(id, { ok: false, error: "undelivered" }),
      );
    };
    const onMessage = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      const message = readFrameMessage(event.data);
      if (!message || message.token !== token) return;
      switch (message.type) {
        case "novogent:ready":
          void pageFontFaces(pageFonts(page)).then((fonts) => post(frameFonts(token, fonts)));
          return;
        case "novogent:height":
          onHeight?.(Math.ceil(message.height));
          return;
        case "novogent:check":
          onFindings?.(message.findings);
          return;
        case "novogent:send":
          void deliver(message.id, message.prompt.trim());
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [token, page, onSend, onHeight, onFindings]);

  const srcDoc = useMemo(
    () =>
      (offline ? OFFLINE : "") +
      pageDocument({
        page,
        css,
        theme,
        surface,
        host: { token, maxLength: PREVIEW_PROMPT_MAX, checks },
        locale,
        data,
      }),
    [page, css, theme, surface, token, checks, locale, data, offline],
  );
  return (
    <iframe
      ref={frame}
      {...marker}
      title={title}
      sandbox={unseen ? UNSEEN_SANDBOX : PAGE_SANDBOX}
      // `*`, because Safari's engine never matches a sandboxed frame against the default `src`.
      allow={unseen ? undefined : "fullscreen *; clipboard-write"}
      tabIndex={unseen ? -1 : undefined}
      srcDoc={srcDoc}
      style={style}
      className={className}
    />
  );
}
