import type { ReactNode } from "react";

/**
 * The bar over a Bot's page and the new Bot screen: a back control on the left, transparent until
 * content scrolls under it, then the ground fading into the content; the small title fades in once
 * the large one has gone under.
 */
export function PageBar({
  title,
  scrolled,
  under,
  leading,
  trailing,
}: {
  title: string;
  scrolled: boolean;
  under: boolean;
  leading: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <header
      data-scrolled={scrolled || undefined}
      className="island-top:title-bar sticky top-(--ng-page-top) z-20 scroll-edge pt-[env(safe-area-inset-top)]"
    >
      <div className="relative mx-auto flex h-(--ng-bar-h) max-w-184 items-center justify-between px-1.5">
        <div className="relative z-10 flex min-w-11 items-center">{leading}</div>
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-x-24 truncate text-center text-subhead font-semibold transition-[opacity,transform] duration-300 ease-out ${under ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"}`}
        >
          {title}
        </span>
        <div className="relative z-10 flex min-w-11 items-center justify-end">{trailing}</div>
      </div>
    </header>
  );
}
