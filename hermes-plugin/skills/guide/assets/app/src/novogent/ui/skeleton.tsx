// Novogent's own, copied from packages/ui/src/components/skeleton.tsx by `pnpm app-kit`.
import { cn } from "./lib/utils";

/**
 * A placeholder bar or shape in `fill-2`, faded in after 120 ms so a fast answer never flashes it.
 * The caller sizes and rounds it and puts the words a screen reader hears beside it.
 */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("block rounded-full bg-fill-2", className)} />;
}

/** The region a skeleton fills: announced once as loading, shown after 120 ms. */
export function SkeletonGroup({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={cn("animate-fade [animation-delay:120ms]", className)}
    >
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
