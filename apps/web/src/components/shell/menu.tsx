import { DropdownMenuContent, DropdownMenuSubContent } from "@novogent/ui/components/dropdown-menu";
import type { ComponentProps } from "react";

import { menuFinalFocus as finalFocus } from "./shell-context";

// Every menu a screen opens comes from here: the shared primitive's look, and focus that goes back
// to the trigger unless an item just moved it elsewhere (a rename field, a sheet).

export {
  DropdownMenu as Menu,
  DropdownMenuGroup as MenuGroup,
  DropdownMenuItem as MenuItem,
  DropdownMenuLabel as MenuLabel,
  DropdownMenuRadioGroup as MenuRadioGroup,
  DropdownMenuRadioItem as MenuRadioItem,
  DropdownMenuSeparator as MenuSeparator,
  DropdownMenuSub as MenuSub,
  DropdownMenuSubTrigger as MenuSubTrigger,
  DropdownMenuTrigger as MenuTrigger,
} from "@novogent/ui/components/dropdown-menu";

export function MenuContent(props: ComponentProps<typeof DropdownMenuContent>) {
  return <DropdownMenuContent finalFocus={finalFocus} {...props} />;
}

export function MenuSubContent(props: ComponentProps<typeof DropdownMenuSubContent>) {
  return <DropdownMenuSubContent finalFocus={finalFocus} {...props} />;
}
