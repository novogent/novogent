import type { AvailableComputer } from "@novogent/api/schemas/computer";
import { BUTTON, KEYSYM, keysymOfKey, typedBetween, type LiveState } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants, IconButton } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { ClipboardPaste, Keyboard, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { useWide } from "@/components/shell/browser";

import { openScreenStream, type ScreenStream } from "./screen-stream";

const LONG_PRESS_MS = 550;
const SCROLL_STEP_PX = 30;
const MOVE_SLOP_PX = 10;

/** Browser buttons (`PointerEvent.buttons`) as the screen's pointer buttons. */
const buttonsOf = (buttons: number) =>
  (buttons & 1 ? BUTTON.left : 0) |
  (buttons & 4 ? BUTTON.middle : 0) |
  (buttons & 2 ? BUTTON.right : 0);

/**
 * The Bot's computer, live and big, over everything. Watching, it shows what the Bot does; in
 * control, the mouse, keys and touches reach the screen, the frame wears the Bot's accent, and
 * giving it back (or closing) returns it to the Bot. Phones get the whole screen, the action under
 * the thumb, a keyboard key and a paste key.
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
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const typing = useRef<HTMLInputElement>(null);
  const pasteField = useRef<HTMLInputElement>(null);
  const stream = useRef<ScreenStream | null>(null);
  const [live, setLive] = useState<LiveState>({ phase: "connecting", attempt: 0 });
  const [size, setSize] = useState(status.size);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [keyboard, setKeyboard] = useState(false);
  const [pasting, setPasting] = useState(false);
  const yours = status.control === "you";
  const wide = useWide();
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setBox({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // One live view while the computer is on, made again whenever it drops.
  useEffect(() => {
    const target = canvas.current;
    if (!target || !status.running) return;
    const opened = openScreenStream({ botId, canvas: target, onState: setLive, onSize: setSize });
    stream.current = opened;
    return () => {
      opened.stop();
      stream.current = null;
    };
  }, [botId, status.running]);

  useEffect(() => {
    if (yours && !coarse) canvas.current?.focus({ preventScroll: true });
    if (!yours) {
      typing.current?.blur();
      setPasting(false);
    }
  }, [yours, coarse]);

  const position = (event: { clientX: number; clientY: number }) => {
    const rect = canvas.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((event.clientX - rect.left) / rect.width) * size.width,
      y: ((event.clientY - rect.top) / rect.height) * size.height,
    };
  };

  const press = (keysym: number) => {
    stream.current?.session?.key(keysym, true);
    stream.current?.session?.key(keysym, false);
  };

  const paste = (text: string) => {
    const session = stream.current?.session;
    if (!session || !text) return;
    if (!session.clipboard(text)) {
      toast.error(t("computer.live.tooLong"));
      return;
    }
    // The page gets a real paste: the text on the screen's clipboard, then Ctrl+V in its browser.
    session.key(KEYSYM.control, true);
    press(KEYSYM.v);
    session.key(KEYSYM.control, false);
  };

  // Mouse, touch and keys reach the screen only while this page has it (Hermes lets them through
  // only then, too).
  useEffect(() => {
    const target = canvas.current;
    if (!target || !yours) return;
    const send = (x: number, y: number, buttons: number) =>
      stream.current?.session?.pointer(x, y, buttons);
    let touch: {
      id: number;
      startX: number;
      startY: number;
      lastY: number;
      at: { x: number; y: number };
      scrolled: boolean;
      held: boolean;
      timer: ReturnType<typeof setTimeout>;
    } | null = null;
    const click = (at: { x: number; y: number }, button: number) => {
      send(at.x, at.y, 0);
      send(at.x, at.y, button);
      send(at.x, at.y, 0);
    };

    const down = (event: PointerEvent) => {
      const at = position(event);
      if (!at) return;
      event.preventDefault();
      target.setPointerCapture(event.pointerId);
      if (event.pointerType !== "touch") {
        send(at.x, at.y, buttonsOf(event.buttons));
        return;
      }
      if (touch) return;
      const started = { x: event.clientX, y: event.clientY };
      touch = {
        id: event.pointerId,
        startX: started.x,
        startY: started.y,
        lastY: started.y,
        at,
        scrolled: false,
        held: false,
        timer: setTimeout(() => {
          if (!touch || touch.scrolled) return;
          touch.held = true;
          click(touch.at, BUTTON.right);
        }, LONG_PRESS_MS),
      };
    };
    const move = (event: PointerEvent) => {
      const at = position(event);
      if (!at) return;
      if (event.pointerType !== "touch") {
        send(at.x, at.y, buttonsOf(event.buttons));
        return;
      }
      if (!touch || touch.id !== event.pointerId) return;
      const far =
        Math.abs(event.clientX - touch.startX) > MOVE_SLOP_PX ||
        Math.abs(event.clientY - touch.startY) > MOVE_SLOP_PX;
      if (!far && !touch.scrolled) return;
      touch.scrolled = true;
      clearTimeout(touch.timer);
      // A finger dragged up scrolls the page down, as on a phone.
      while (Math.abs(event.clientY - touch.lastY) >= SCROLL_STEP_PX) {
        const upward = event.clientY < touch.lastY;
        const wheel = upward ? BUTTON.wheelDown : BUTTON.wheelUp;
        send(touch.at.x, touch.at.y, wheel);
        send(touch.at.x, touch.at.y, 0);
        touch.lastY += upward ? -SCROLL_STEP_PX : SCROLL_STEP_PX;
      }
    };
    const up = (event: PointerEvent) => {
      const at = position(event);
      if (event.pointerType !== "touch") {
        if (at) send(at.x, at.y, buttonsOf(event.buttons));
        return;
      }
      if (!touch || touch.id !== event.pointerId) return;
      clearTimeout(touch.timer);
      if (!touch.scrolled && !touch.held) click(touch.at, BUTTON.left);
      touch = null;
    };
    const cancel = () => {
      if (touch) clearTimeout(touch.timer);
      touch = null;
    };
    const wheel = (event: WheelEvent) => {
      const at = position(event);
      if (!at) return;
      event.preventDefault();
      const button =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX > 0
            ? BUTTON.wheelRight
            : BUTTON.wheelLeft
          : event.deltaY > 0
            ? BUTTON.wheelDown
            : BUTTON.wheelUp;
      send(at.x, at.y, button);
      send(at.x, at.y, 0);
    };
    const keys = (down: boolean) => (event: KeyboardEvent) => {
      // Shift+Escape leaves the screen, so the keyboard is never caught in it.
      if (down && event.key === "Escape" && event.shiftKey) {
        event.preventDefault();
        action.current?.focus();
        return;
      }
      // Ctrl+V or Cmd+V comes back as a paste event with the text, which goes in as a real paste.
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "v") return;
      if (event.isComposing) return;
      const keysym = keysymOfKey(event.key, event.code);
      if (keysym === null) return;
      event.preventDefault();
      stream.current?.session?.key(keysym, down);
    };
    const keyDown = keys(true);
    const keyUp = keys(false);
    const pasted = (event: ClipboardEvent) => {
      event.preventDefault();
      paste(event.clipboardData?.getData("text/plain") ?? "");
    };
    const menu = (event: Event) => event.preventDefault();

    target.addEventListener("pointerdown", down);
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", cancel);
    target.addEventListener("wheel", wheel, { passive: false });
    target.addEventListener("keydown", keyDown);
    target.addEventListener("keyup", keyUp);
    target.addEventListener("paste", pasted);
    target.addEventListener("contextmenu", menu);
    return () => {
      cancel();
      target.removeEventListener("pointerdown", down);
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", cancel);
      target.removeEventListener("wheel", wheel);
      target.removeEventListener("keydown", keyDown);
      target.removeEventListener("keyup", keyUp);
      target.removeEventListener("paste", pasted);
      target.removeEventListener("contextmenu", menu);
    };
    // `position` and `paste` read refs and the current size only.
  }, [yours, size.width, size.height]);

  // A phone's keyboard types through a field nobody sees: a change to it is the keys that made it,
  // which also covers autocorrect, dictation and a code the keyboard offers.
  useEffect(() => {
    const field = typing.current;
    if (!field) return;
    let sent = "";
    const input = () => {
      for (const keysym of typedBetween(sent, field.value)) press(keysym);
      sent = field.value;
    };
    const keyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (event.key === "Backspace" && field.value) return;
      if (event.key === "Enter" || event.key === "Backspace" || event.key === "Tab") {
        event.preventDefault();
        press(keysymOfKey(event.key, event.code) ?? KEYSYM.enter);
        if (event.key === "Enter") field.value = sent = "";
      }
    };
    const focus = () => setKeyboard(true);
    const blur = () => {
      field.value = sent = "";
      setKeyboard(false);
    };
    field.addEventListener("input", input);
    field.addEventListener("keydown", keyDown);
    field.addEventListener("focus", focus);
    field.addEventListener("blur", blur);
    return () => {
      field.removeEventListener("input", input);
      field.removeEventListener("keydown", keyDown);
      field.removeEventListener("focus", focus);
      field.removeEventListener("blur", blur);
    };
  }, []);

  const pasteFromClipboard = () => {
    const openField = () => {
      setPasting(true);
      requestAnimationFrame(() => pasteField.current?.focus({ preventScroll: true }));
    };
    if (!navigator.clipboard?.readText) return openField();
    navigator.clipboard
      .readText()
      .then((text) => (text ? paste(text) : toast(t("computer.live.nothingCopied"))), openField);
  };

  const close = () => {
    if (yours) onGiveBack();
    else onClose();
  };

  const scale =
    box.width && box.height ? Math.min(box.width / size.width, box.height / size.height) : 0;
  const title =
    status.control === "you"
      ? t("computer.live.you")
      : status.control === "you-elsewhere"
        ? t("computer.live.youElsewhere")
        : status.control === "someone"
          ? t("computer.live.someone")
          : t("computer.live.title", { name });
  const line = !status.running
    ? t("computer.live.off")
    : live.phase === "live"
      ? status.control === "bot"
        ? t("computer.live.live")
        : t("computer.live.waits", { name })
      : live.phase === "reconnecting"
        ? t("computer.live.reconnecting")
        : live.phase === "off"
          ? t("computer.live.off")
          : live.phase === "ended"
            ? t(
                live.why === "signed-out"
                  ? "computer.live.signedOut"
                  : live.why === "refused"
                    ? "computer.live.refused"
                    : "computer.live.unavailable",
              )
            : t("computer.live.connecting");

  const primary = (
    <button
      ref={action}
      type="button"
      disabled={busy || !status.running}
      aria-busy={busy || undefined}
      data-computer-action={yours ? "give-back" : "take-over"}
      onClick={() => (yours ? onGiveBack() : onTakeOver())}
      className={cn(
        buttonVariants({ variant: yours ? "primary" : "secondary", size: wide ? "md" : "lg" }),
        "min-w-0",
        !wide && "flex-1",
        !yours && "bg-ink text-bg hover:bg-ink/88",
      )}
    >
      <span className="truncate">
        {yours
          ? t("computer.actions.giveBackTo", { name })
          : status.control === "bot"
            ? t("computer.actions.takeOver")
            : t("computer.actions.takeOverHere")}
      </span>
    </button>
  );

  return (
    <dialog
      ref={dialog}
      data-live-viewer
      data-live-state={live.phase}
      data-control={status.control}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      className="fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none flex-col overflow-hidden border-0 bg-bg p-0 text-ink outline-none backdrop:bg-scrim open:animate-fade min-[900px]:m-auto min-[900px]:h-[min(820px,90dvh)] min-[900px]:w-[min(1240px,94vw)] min-[900px]:rounded-3xl min-[900px]:shadow-sheet"
    >
      <header className="flex h-[calc(4rem+var(--ng-inset-top))] shrink-0 items-center gap-3 px-4 pt-(--ng-inset-top) min-[900px]:h-18 min-[900px]:px-6 min-[900px]:pt-0">
        <BotFace
          botId={botId}
          hue={hue}
          size={34}
          state={status.control === "bot" ? "working" : "waiting"}
        />
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="truncate text-subhead font-semibold">
            {title}
          </h2>
          <p
            className="flex min-w-0 items-center gap-1.5 text-caption text-ink-2"
            aria-live="polite"
          >
            {live.phase === "live" && status.control === "bot" ? (
              <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-success" />
            ) : null}
            <span className="truncate">{line}</span>
          </p>
        </div>
        {wide ? primary : null}
        <IconButton
          variant="filled"
          data-computer-action="close"
          onClick={close}
          label={yours ? t("computer.live.closeAndGiveBack") : t("computer.live.close")}
        >
          <X aria-hidden />
        </IconButton>
      </header>

      {status.ask ? (
        <p
          data-computer-ask
          title={status.ask.detail ? `${status.ask.step}\n${status.ask.detail}` : status.ask.step}
          className="mx-3 mb-2 flex min-w-0 shrink-0 items-baseline gap-2 rounded-full bg-accent-soft px-4 py-2 text-footnote min-[900px]:mx-6"
        >
          <span className="shrink-0 text-ink-2">{t("computer.ask.banner", { name })}</span>
          <span className="min-w-0 truncate font-medium">{status.ask.step}</span>
        </p>
      ) : null}

      <div
        ref={stage}
        className="relative flex min-h-0 flex-1 items-center justify-center px-3 pb-3 min-[900px]:px-6 min-[900px]:pb-6"
      >
        <div
          className={`relative overflow-hidden rounded-lg bg-sunken transition-shadow duration-300 ${yours ? "ring-2 ring-accent outline-5 outline-offset-2 outline-accent-soft" : "ring-[0.5px] ring-line-strong"}`}
          style={{ width: size.width * scale, height: size.height * scale }}
        >
          <canvas
            ref={canvas}
            width={size.width}
            height={size.height}
            tabIndex={yours ? 0 : -1}
            role={yours ? "application" : "img"}
            aria-label={
              yours ? t("computer.live.screenYours", { name }) : t("computer.live.screen", { name })
            }
            className={`block size-full touch-none outline-none select-none ${yours ? "cursor-default" : "pointer-events-none"}`}
          />
          {live.phase !== "live" ? (
            <div className="absolute inset-0 animate-fade">
              {still ? (
                <img
                  src={still}
                  alt=""
                  draggable={false}
                  className="block size-full object-cover opacity-60"
                />
              ) : null}
              <p className="absolute inset-0 grid place-items-center px-8 text-center text-subhead text-ink-2">
                {line}
              </p>
            </div>
          ) : null}
        </div>
        <input
          ref={typing}
          aria-label={t("computer.live.typeField")}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          tabIndex={-1}
          className="pointer-events-none absolute bottom-0 left-1/2 size-px opacity-0"
        />
      </div>

      {yours && !coarse ? (
        <p className="shrink-0 px-6 pb-4 text-center text-caption text-ink-2">
          {t("computer.live.keysHint")}
        </p>
      ) : null}

      {wide ? null : (
        <footer className="shrink-0 px-4 pt-1 pb-[max(16px,env(safe-area-inset-bottom))]">
          {pasting ? (
            <div className="flex items-center gap-3">
              <Input
                ref={pasteField}
                aria-label={t("computer.live.pasteField")}
                placeholder={t("computer.live.pasteHere")}
                autoComplete="off"
                spellCheck={false}
                className="h-13 flex-1"
                onPaste={(event) => {
                  event.preventDefault();
                  paste(event.clipboardData.getData("text/plain"));
                  setPasting(false);
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || !event.currentTarget.value) return;
                  event.preventDefault();
                  paste(event.currentTarget.value);
                  setPasting(false);
                }}
                onBlur={() => setPasting(false)}
              />
              <IconButton
                variant="filled"
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => setPasting(false)}
                label={t("computer.live.cancelPaste")}
                className="size-13"
              >
                <X aria-hidden />
              </IconButton>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              {yours ? (
                <>
                  <IconButton
                    variant="filled"
                    aria-pressed={keyboard}
                    label={keyboard ? t("computer.live.hideKeyboard") : t("computer.live.keyboard")}
                    // Before focus moves: a phone opens its keyboard only from within the tap.
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => {
                      const field = typing.current;
                      if (!field) return;
                      if (document.activeElement === field) field.blur();
                      else field.focus({ preventScroll: true });
                    }}
                    className="size-13"
                  >
                    <Keyboard aria-hidden />
                  </IconButton>
                  <IconButton
                    variant="filled"
                    label={t("computer.live.paste")}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={pasteFromClipboard}
                    className="size-13"
                  >
                    <ClipboardPaste aria-hidden />
                  </IconButton>
                </>
              ) : null}
              {primary}
            </div>
          )}
        </footer>
      )}
    </dialog>
  );
}
