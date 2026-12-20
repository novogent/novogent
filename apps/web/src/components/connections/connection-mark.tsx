import { connectionInitial } from "@novogent/core";

/** A connection's mark: its initial on a neutral tile. Novogent ships no third-party logo. */
export function ConnectionMark({ name, size = 40 }: { name: string; size?: 40 | 64 }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center bg-fill-2 font-semibold text-ink-2 ${size === 64 ? "size-16 rounded-xl text-title" : "size-10 rounded-md text-body"}`}
    >
      {connectionInitial(name)}
    </span>
  );
}
