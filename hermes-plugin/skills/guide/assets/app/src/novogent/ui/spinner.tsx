// Novogent's own, copied from packages/ui/src/components/spinner.tsx by `pnpm app-kit`.
import { cn } from "./lib/utils";
import { LoaderCircle } from "lucide-react";

/** Work in progress, at the size of the icon it stands in for. Decorative: say what loads in words. */
export function Spinner({ className }: { className?: string }) {
  return (
    <LoaderCircle
      aria-hidden
      strokeWidth={2.25}
      className={cn("size-4.5 shrink-0 animate-spin", className)}
    />
  );
}
