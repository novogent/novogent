import { cn } from "@novogent/ui/lib/utils";
import type { CSSProperties } from "react";

/**
 * A person's mark: their picture, or the first letter of their name on the disc `className` paints.
 * The caller gives its size and, for the letter, its fill, ink and type size.
 */
export function PersonMark({
  name,
  picture,
  className,
  style,
  ...data
}: {
  name: string;
  picture: string | null;
  className: string;
  style?: CSSProperties;
} & { [hook: `data-${string}`]: string | undefined }) {
  if (picture)
    return (
      <img
        {...data}
        src={picture}
        alt=""
        aria-hidden
        data-person-picture=""
        className={cn("shrink-0 rounded-full object-cover", className)}
        style={style}
      />
    );
  return (
    <span
      {...data}
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-full font-semibold", className)}
      style={style}
    >
      {(/[\p{L}\p{N}]/u.exec(name)?.[0] ?? "?").toLocaleUpperCase()}
    </span>
  );
}
