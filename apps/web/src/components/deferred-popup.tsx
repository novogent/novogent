import {
  useEffect,
  useState,
  type ComponentPropsWithoutRef,
  type ComponentType,
  type KeyboardEvent,
} from "react";

import { deferred } from "@/lib/deferred";

/** The trigger's own props: the plain button wears them first, then the loaded popup's trigger. */
export type PopupTriggerProps = ComponentPropsWithoutRef<"button"> & {
  [data: `data-${string}`]: string;
};

/** What a deferred popup's module receives besides its own props. */
export interface DeferredPopupProps {
  trigger: PopupTriggerProps;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type Outer<P> = P & {
  trigger: PopupTriggerProps;
  /** Controlled when given, as when a right click or a held finger opens a menu. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

/**
 * Defers a menu's or popover's module, with the popup primitive and its positioning code, to its
 * first use, so a screen of such buttons downloads no popup before one opens. Until then the trigger
 * is a plain button with the same props: pointing at or focusing it starts the download, and a press
 * (or an arrow key on a menu button) or an `open` from the caller mounts the loaded popup open. A
 * failed download closes it again, and the next press tries again.
 */
export function deferPopup<P extends object>(
  kind: "menu" | "dialog",
  fetch: () => Promise<ComponentType<P & DeferredPopupProps>>,
): ComponentType<Outer<P>> {
  const module = deferred(fetch);

  return function DeferredPopup(props: Outer<P>) {
    const Popup = module.useLoaded();
    const [ownOpen, setOwnOpen] = useState(false);
    // A button turns into the real trigger when its popup first opens, and stays one: a swap while
    // it holds focus would drop the focus, and a closing popup hands focus back to its trigger.
    const [used, setUsed] = useState(false);
    const open = props.open ?? ownOpen;
    const onOpenChange = props.onOpenChange ?? setOwnOpen;
    useEffect(() => {
      if (open && !Popup) module.load().catch(() => onOpenChange(false));
    }, [open, Popup, onOpenChange]);

    if (Popup && (used || open)) {
      if (!used) setUsed(true);
      return <Popup {...props} open={open} onOpenChange={onOpenChange} />;
    }

    const { trigger } = props;
    return (
      <button
        type="button"
        aria-haspopup={kind}
        aria-expanded={false}
        {...trigger}
        onPointerEnter={(event) => {
          trigger.onPointerEnter?.(event);
          module.preload();
        }}
        onFocus={(event) => {
          trigger.onFocus?.(event);
          module.preload();
        }}
        onClick={(event) => {
          trigger.onClick?.(event);
          onOpenChange(true);
        }}
        onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
          trigger.onKeyDown?.(event);
          if (kind !== "menu" || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
          event.preventDefault();
          onOpenChange(true);
        }}
      />
    );
  };
}
