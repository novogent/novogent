// Novogent's own, copied from packages/ui/src/components/dropdown-menu.tsx by `pnpm app-kit`.
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { usePopupLayer } from "./hooks/use-popup-layer";
import { cn } from "./lib/utils";
import { CheckIcon, ChevronRightIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

/**
 * Novogent's menus: an `elevated` popup with a 20 px radius, a hairline ring and 6 px padding, and
 * 44 px rows (14 px radius, concentric with the popup) that turn `fill-2` when highlighted. A row
 * reads its words on the left and its icon, check or chevron on the right.
 */
export const menuPopupClass =
  "max-h-(--available-height) w-auto min-w-52 max-w-72 origin-(--transform-origin) overflow-x-hidden overflow-y-auto overscroll-contain rounded-lg bg-elevated p-1 text-ink shadow-float outline-none duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 motion-reduce:animate-none";

const menuRowClass =
  "relative flex min-h-control-row cursor-default items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-subhead text-ink outline-none select-none data-disabled:pointer-events-none data-disabled:text-ink-3 data-highlighted:bg-fill-2 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg]:text-ink-2 [&_svg:not([class*='size-'])]:size-4";

function DropdownMenu({ ...props }: MenuPrimitive.Root.Props) {
  return <MenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

function DropdownMenuTrigger({ ...props }: MenuPrimitive.Trigger.Props) {
  return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

function DropdownMenuContent({
  align = "start",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 6,
  className,
  ...props
}: MenuPrimitive.Popup.Props &
  Pick<MenuPrimitive.Positioner.Props, "align" | "alignOffset" | "side" | "sideOffset">) {
  const layer = usePopupLayer();
  return (
    <MenuPrimitive.Portal container={layer}>
      <MenuPrimitive.Positioner
        className="isolate z-50 outline-none"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        collisionPadding={12}
      >
        <MenuPrimitive.Popup
          data-slot="dropdown-menu-content"
          className={cn(menuPopupClass, className)}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

function DropdownMenuGroup({ ...props }: MenuPrimitive.Group.Props) {
  return <MenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />;
}

/**
 * Names a `DropdownMenuGroup` or `DropdownMenuRadioGroup` and must sit inside one: outside a group
 * Base UI throws "MenuGroupContext is missing" when the menu opens.
 */
function DropdownMenuLabel({ className, ...props }: MenuPrimitive.GroupLabel.Props) {
  return (
    <MenuPrimitive.GroupLabel
      data-slot="dropdown-menu-label"
      className={cn("px-2.5 pt-2 pb-1 text-footnote font-medium text-ink-2", className)}
      {...props}
    />
  );
}

/** A menu row: its words, then its icon at the end. `danger` is for an action that removes. */
function DropdownMenuItem({
  icon,
  danger = false,
  className,
  children,
  ...props
}: MenuPrimitive.Item.Props & { icon?: ReactNode; danger?: boolean }) {
  return (
    <MenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-variant={danger ? "destructive" : undefined}
      className={cn(menuRowClass, danger && "text-danger [&_svg]:text-danger", className)}
      {...props}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {icon}
    </MenuPrimitive.Item>
  );
}

function DropdownMenuSub({ ...props }: MenuPrimitive.SubmenuRoot.Props) {
  return <MenuPrimitive.SubmenuRoot data-slot="dropdown-menu-sub" {...props} />;
}

/** A row that opens a submenu beside it, with a chevron at its end. */
function DropdownMenuSubTrigger({
  className,
  children,
  ...props
}: MenuPrimitive.SubmenuTrigger.Props) {
  return (
    <MenuPrimitive.SubmenuTrigger
      data-slot="dropdown-menu-sub-trigger"
      className={cn(menuRowClass, "data-popup-open:bg-fill-2", className)}
      {...props}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <ChevronRightIcon className="size-4 rtl:-scale-x-100" />
    </MenuPrimitive.SubmenuTrigger>
  );
}

function DropdownMenuSubContent({
  align = "start",
  alignOffset = -6,
  side = "inline-end",
  sideOffset = 4,
  ...props
}: ComponentProps<typeof DropdownMenuContent>) {
  return (
    <DropdownMenuContent
      data-slot="dropdown-menu-sub-content"
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      {...props}
    />
  );
}

/** A choice that is on or off, with a check at its end while on. */
function DropdownMenuCheckboxItem({
  className,
  children,
  ...props
}: MenuPrimitive.CheckboxItem.Props) {
  return (
    <MenuPrimitive.CheckboxItem
      data-slot="dropdown-menu-checkbox-item"
      className={cn(menuRowClass, className)}
      {...props}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <MenuPrimitive.CheckboxItemIndicator className="flex">
        <CheckIcon strokeWidth={2.25} />
      </MenuPrimitive.CheckboxItemIndicator>
    </MenuPrimitive.CheckboxItem>
  );
}

function DropdownMenuRadioGroup({ ...props }: MenuPrimitive.RadioGroup.Props) {
  return <MenuPrimitive.RadioGroup data-slot="dropdown-menu-radio-group" {...props} />;
}

/** One choice of a menu's radio group, with a check at its end when chosen; it closes the menu. */
function DropdownMenuRadioItem({
  className,
  children,
  closeOnClick = true,
  ...props
}: MenuPrimitive.RadioItem.Props) {
  return (
    <MenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      closeOnClick={closeOnClick}
      className={cn(menuRowClass, className)}
      {...props}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <MenuPrimitive.RadioItemIndicator className="flex">
        <CheckIcon strokeWidth={2.25} />
      </MenuPrimitive.RadioItemIndicator>
    </MenuPrimitive.RadioItem>
  );
}

function DropdownMenuSeparator({ className, ...props }: MenuPrimitive.Separator.Props) {
  return (
    <MenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn("-mx-1 my-1 h-px bg-line", className)}
      {...props}
    />
  );
}

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
};
