import { PREVIEW_PROMPT_MAX } from "@novogent/api/schemas/chat";
import {
  FRAME_KIT_CSS,
  frameAck,
  framed,
  frameScript,
  readFrameMessage,
  type FrameAck,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Maximize2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Lightbox } from "@/components/lightbox";
import { PAGE_SANDBOX, useFrameLocale, useThemeHead } from "@/lib/page-frame";

const MIN_HEIGHT = 120;
const MAX_HEIGHT = 1200;
/** Hermes lets a widget send one prompt a second. */
const SEND_GAP_MS = 1000;

/** Hands a page's prompt to its Bot as a turn with no message of the person shown. */
export type FrameSend = (prompt: string) => Promise<void>;

/**
 * A Bot's page drawn live in a reply: a closed frame that follows the chat's theme and its
 * content's height, with Novogent's kit and `window.novogent.data`, under a caption with the way to
 * full screen. Without `onSend` (outside a Bot's chat) its prompts answer undelivered.
 */
export function LiveFramePage({
  marker,
  page,
  title,
  caption,
  data = null,
  start,
  onSend,
}: {
  /** What the page shows, named on the figure: a preview's file or a view's name. */
  marker: { "data-preview": string } | { "data-view": string };
  page: string;
  /** The frame's accessible name. */
  title: string;
  caption: ReactNode;
  data?: unknown;
  start: number;
  onSend: FrameSend | null;
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLElement>(null);
  const head = useThemeHead(box, FRAME_KIT_CSS);
  const [full, setFull] = useState(false);
  const frame = { page, title, head: head ?? "", data, onSend };

  return (
    <figure ref={box} {...marker} className="m-0 flex flex-col gap-1">
      {head ? <LiveFrame {...frame} start={start} /> : <div style={{ height: start }} />}
      <figcaption className="flex items-center justify-between gap-2 text-caption text-ink-2">
        <span className="min-w-0 truncate">{caption}</span>
        <Button
          variant="quiet"
          size="sm"
          data-preview-full
          onClick={() => setFull(true)}
          icon={<Maximize2 aria-hidden />}
          className="gap-1 px-2 [&_svg]:size-3.5"
        >
          {t("common.fullScreen")}
        </Button>
      </figcaption>
      {head ? (
        <Lightbox
          open={full}
          onClose={() => setFull(false)}
          title={title}
          className="place-items-stretch px-0 pb-0"
        >
          <LiveFrame {...frame} start={start} fill />
        </Lightbox>
      ) : null}
    </figure>
  );
}

/** A page's frame and the bridge that carries its height and its prompts out. */
function LiveFrame({
  page,
  title,
  head,
  data,
  start,
  fill,
  onSend,
}: {
  page: string;
  title: string;
  head: string;
  data: unknown;
  start: number;
  /** Fills the box it sits in, as in the lightbox, instead of growing with its content. */
  fill?: boolean;
  onSend: FrameSend | null;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const token = useMemo(() => crypto.randomUUID(), []);
  const locale = useFrameLocale();
  const [height, setHeight] = useState(start);
  const lastSend = useRef(0);

  useEffect(() => {
    // The frame's origin is opaque, so its answer can only be addressed to "*"; it carries no data.
    const reply = (id: number, ack: FrameAck) =>
      frame.current?.contentWindow?.postMessage(frameAck(token, id, ack), "*");
    const onMessage = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      const message = readFrameMessage(event.data);
      if (!message || message.token !== token) return;
      if (message.type === "novogent:height") {
        setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.ceil(message.height))));
        return;
      }
      const { id } = message;
      const prompt = message.prompt.trim();
      if (!onSend) return reply(id, { ok: false, error: "undelivered" });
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
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [token, onSend]);

  const srcDoc = useMemo(
    () =>
      framed(
        page,
        head + frameScript({ host: { token, maxLength: PREVIEW_PROMPT_MAX }, locale, data }),
      ),
    [page, head, token, locale, data],
  );
  return (
    <iframe
      ref={frame}
      title={title}
      sandbox={PAGE_SANDBOX}
      allow="fullscreen; clipboard-write"
      allowFullScreen
      srcDoc={srcDoc}
      style={fill ? undefined : { height }}
      className={
        fill
          ? "size-full border-0 bg-transparent"
          : "w-full max-w-240 rounded-xl border-0 bg-transparent"
      }
    />
  );
}
