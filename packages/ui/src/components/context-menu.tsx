"use client";

import {
  ContextMenu as ContextMenuPrimitive,
  type ContextMenuPopupProps,
  type ContextMenuRootProps,
  type ContextMenuTriggerProps,
} from "@base-ui/react/context-menu";
import { usePopupLayer } from "@novogent/ui/hooks/use-popup-layer";
import { cn } from "@novogent/ui/lib/utils";

import { menuPopupClass } from "./dropdown-menu";

/**
 * A menu a right click or a held finger opens at the pointer. Its rows are the dropdown menu's own
 * (`DropdownMenuItem`, `DropdownMenuSeparator`), which work inside it unchanged.
 */
function ContextMenu({ ...props }: ContextMenuRootProps) {
  return <ContextMenuPrimitive.Root {...props} />;
}

/** The area a right click or a held finger opens the menu from. */
function ContextMenuTrigger({ ...props }: ContextMenuTriggerProps) {
  return <ContextMenuPrimitive.Trigger data-slot="context-menu-trigger" {...props} />;
}

function ContextMenuContent({ className, ...props }: ContextMenuPopupProps) {
  const layer = usePopupLayer();
  return (
    <ContextMenuPrimitive.Portal container={layer}>
      <ContextMenuPrimitive.Positioner className="isolate z-50 outline-none" collisionPadding={12}>
        <ContextMenuPrimitive.Popup
          data-slot="context-menu-content"
          className={cn(menuPopupClass, className)}
          {...props}
        />
      </ContextMenuPrimitive.Positioner>
    </ContextMenuPrimitive.Portal>
  );
}

export { ContextMenu, ContextMenuContent, ContextMenuTrigger };
