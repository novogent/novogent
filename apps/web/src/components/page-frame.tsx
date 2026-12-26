import { PREVIEW_PROMPT_MAX } from "@novogent/api/schemas/chat";
import type { PageFindings } from "@novogent/api/schemas/pages";
import {
  deliverPrompt,
  frameAck,
  frameFonts,
  framePoint,
  pageDocument,
  readFrameMessage,
  type FrameAck,
  type FrameSend,
  type FrameTheme,
  type Pointing,
} from "@novogent/core";
import { pageFonts } from "@novogent/tokens/page";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { isPressedIn } from "@/components/apps/pressed";
import { pageFontFaces } from "@/lib/page-fonts";
import { useFrameLocale } from "@/lib/page-frame";
import { randomId } from "@/lib/random-id";

/** Everything a Bot's page may do: run scripts, load from the web, submit, open links, save files. */
const PAGE_SANDBOX =
  "allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals";
/** A page drawn only to be measured opens nothing and asks nothing. */
const UNSEEN_SANDBOX = "allow-scripts";
const PAGE_ALLOW = "fullscreen *; clipboard-write";
/**
 * What keeps a page to what it holds: nothing loads, connects or submits outside it. It stands
 * before the page's own first tag, so no script of the page runs without it.
 */
const OFFLINE =
  `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'unsafe-inline' ` +
  `'unsafe-eval' 'wasm-unsafe-eval' data: blob:; connect-src data: blob:; frame-src 'none'; ` +
  `object-src 'none'; form-action 'none'; base-uri 'none'">`;

const attribute = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

/**
 * The page in a frame of its own inside a small one of Novogent's, which hands messages between the
 * two. A page may lead its own frame to any address, with its data in it, and only the policy of
 * the document around it can refuse that.
 */
const carried = (
  page: string,
  { title, sandbox, scheme }: Record<"title" | "sandbox" | "scheme", string>,
) =>
  `${OFFLINE}<meta name="color-scheme" content="${scheme}"><style>html,body{margin:0;height:100%;overflow:hidden;` +
  `background:transparent}iframe{display:block;width:100%;height:100%;border:0}</style><script>` +
  `addEventListener("message",function(e){var f=document.querySelector("iframe").contentWindow;` +
  `if(e.source===f)parent.postMessage(e.data,"*");else if(e.source===parent)f.postMessage(e.data,"*");});</script>` +
  `<iframe aria-label="${attribute(title)}" sandbox="${sandbox}" allow="${PAGE_ALLOW}" ` +
  `srcdoc="${attribute(OFFLINE + page)}"></iframe>`;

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
  pointing = null,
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
  /** Lets the person point at a part of the page, where the host around the frame offers it. */
  pointing?: Pointing | null;
  /** Drawn out of the person's sight, to be measured for its Bot. */
  unseen?: boolean;
  /** The page gets no network: it draws somebody's data and was not written by who reads it. */
  offline?: boolean;
  className: string;
  style?: CSSProperties;
  marker?: { "data-html": boolean };
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [token] = useState(randomId);
  const locale = useFrameLocale();
  const lastSend = useRef(0);
  const checks = onFindings !== undefined;
  const connect = pointing?.connect;
  const hear = pointing?.hear;
  const loaded = useRef(false);
  const unlink = useRef<(() => void) | null>(null);
  /** Each document the frame loads is pointed at afresh. */
  const link = useCallback(() => {
    unlink.current?.();
    unlink.current =
      connect?.((command) =>
        frame.current?.contentWindow?.postMessage(framePoint(token, command), "*"),
      ) ?? null;
  }, [connect, token]);
  useEffect(() => {
    if (loaded.current) link();
    return () => {
      unlink.current?.();
      unlink.current = null;
    };
  }, [link]);

  useEffect(() => {
    // The frame's origin is opaque, so a message can only be addressed to "*"; none carries data of
    // the company's.
    const post = (message: unknown) => frame.current?.contentWindow?.postMessage(message, "*");
    const reply = (id: number, ack: FrameAck) => post(frameAck(token, id, ack));
    const deliver = (id: number, prompt: string) =>
      deliverPrompt(prompt, {
        onSend,
        pressed: async () => isPressedIn(frame.current),
        lastSend,
        reply: (ack) => reply(id, ack),
      });
    const onMessage = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      const message = readFrameMessage(event.data);
      if (!message || message.token !== token) return;
      switch (message.type) {
        case "novogent:ready":
          loaded.current = true;
          link();
          void pageFontFaces(pageFonts(page)).then((fonts) => post(frameFonts(token, fonts)));
          return;
        case "novogent:height":
          onHeight?.(Math.ceil(message.height));
          return;
        case "novogent:check":
          onFindings?.(message.findings);
          return;
        case "novogent:pointing":
        case "novogent:pointed":
          hear?.(message);
          return;
        case "novogent:send":
          void deliver(message.id, message.prompt.trim());
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [token, page, onSend, onHeight, onFindings, link, hear]);

  const sandbox = unseen ? UNSEEN_SANDBOX : PAGE_SANDBOX;
  const srcDoc = useMemo(() => {
    const drawn = pageDocument({
      page,
      css,
      theme,
      surface,
      host: { token, maxLength: PREVIEW_PROMPT_MAX, checks },
      locale,
      data,
    });
    return offline ? carried(drawn, { title, sandbox, scheme: theme.scheme }) : drawn;
  }, [page, css, theme, surface, token, checks, locale, data, offline, title, sandbox]);
  return (
    <iframe
      ref={frame}
      {...marker}
      title={title}
      sandbox={sandbox}
      // `*`, because Safari's engine never matches a sandboxed frame against the default `src`.
      allow={unseen ? undefined : PAGE_ALLOW}
      tabIndex={unseen ? -1 : undefined}
      srcDoc={srcDoc}
      style={style}
      className={className}
    />
  );
}
