import { cn } from "@novogent/ui/lib/utils";

/**
 * A Lucide icon a person or a Bot chose, for a company app or a topic, drawn from the SVG the server sends as a mask over a rect of the
 * current colour. It is an `svg` itself, so every rule that colours or sizes a row's drawn icons
 * (`[&_svg]:…`, such as the current rail row's ink) reaches it too.
 */
export function AppIcon({ mask, className }: { mask: string; className?: string }) {
  return (
    <svg
      aria-hidden
      data-app-icon
      width="24"
      height="24"
      viewBox="0 0 24 24"
      className={cn("inline-block shrink-0", className)}
      style={{
        maskImage: `url("${mask}")`,
        maskSize: "contain",
        maskRepeat: "no-repeat",
        maskPosition: "center",
      }}
    >
      <rect width="24" height="24" fill="currentColor" />
    </svg>
  );
}
