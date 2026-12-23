// Novogent's own, copied from packages/ui/src/components/popover.tsx by `pnpm app-kit`.
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { usePopupLayer } from "./hooks/use-popup-layer";
import { cn } from "./lib/utils";

function Popover({ ...props }: PopoverPrimitive.Root.Props) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

function PopoverTrigger({ ...props }: PopoverPrimitive.Trigger.Props) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

/**
 * The floating panel on Novogent's elevated surface, anchored to its trigger or to `anchor`. Inside a sheet, pass
 * the `container` from `useDialogContainer` so the panel is not inert under the modal dialog; a
 * layer that provides `PopupLayer` (the phone's menu) needs none. `collisionBoundary` keeps the
 * panel inside an element (a chat's log) instead of the window; `collisionAvoidance` says which
 * sides it may move to when the room runs out.
 */
function PopoverContent({
  anchor,
  align = "start",
  side = "bottom",
  sideOffset = 6,
  collisionBoundary,
  collisionAvoidance,
  collisionPadding = 16,
  container,
  className,
  ...props
}: PopoverPrimitive.Popup.Props &
  Pick<
    PopoverPrimitive.Positioner.Props,
    | "anchor"
    | "align"
    | "side"
    | "sideOffset"
    | "collisionBoundary"
    | "collisionAvoidance"
    | "collisionPadding"
  > &
  Pick<PopoverPrimitive.Portal.Props, "container">) {
  const layer = usePopupLayer();
  return (
    <PopoverPrimitive.Portal container={container ?? layer}>
      <PopoverPrimitive.Positioner
        className="isolate z-50 outline-none"
        {...(anchor ? { anchor } : {})}
        align={align}
        side={side}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        {...(collisionBoundary ? { collisionBoundary } : {})}
        {...(collisionAvoidance ? { collisionAvoidance } : {})}
      >
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          className={cn(
            "max-h-(--available-height) w-72 max-w-(--available-width) origin-(--transform-origin) overflow-y-auto rounded-lg bg-elevated p-1 text-ink shadow-float outline-none",
            "duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 motion-reduce:animate-none",
            className,
          )}
          {...props}
        />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

function PopoverTitle({ className, ...props }: PopoverPrimitive.Title.Props) {
  return <PopoverPrimitive.Title data-slot="popover-title" className={className} {...props} />;
}

/** Closes the popover; a modal popover needs one inside it to trap focus and let touch readers out. */
function PopoverClose({ ...props }: PopoverPrimitive.Close.Props) {
  return <PopoverPrimitive.Close data-slot="popover-close" {...props} />;
}

export { Popover, PopoverClose, PopoverContent, PopoverTitle, PopoverTrigger };
