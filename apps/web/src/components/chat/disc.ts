import { iconButtonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";

/**
 * A round button of the chat header: grey on the wide frame's white panel, white on a phone's grey
 * ground, as the drawings have them.
 */
export function chatDisc(wide: boolean): string {
  return wide
    ? cn(
        iconButtonVariants({ variant: "filled", size: "lg" }),
        "compact:size-10 island-top:size-(--ng-bar-control)",
      )
    : iconButtonVariants({ variant: "raised", size: "lg" });
}
