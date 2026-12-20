import { cn } from "@novogent/ui/lib/utils";

/**
 * A company app's Lucide icon, drawn from the SVG the server sends as a mask, so it takes the ink
 * of the place it sits in as a drawn icon does.
 */
export function AppIcon({ mask, className }: { mask: string; className?: string }) {
  return (
    <span
      aria-hidden
      data-app-icon
      className={cn("inline-block shrink-0 bg-current", className)}
      style={{
        maskImage: `url("${mask}")`,
        maskSize: "contain",
        maskRepeat: "no-repeat",
        maskPosition: "center",
      }}
    />
  );
}
