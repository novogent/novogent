import { NOVOGENT_MARK } from "@novogent/tokens";

/**
 * Novogent's mark: the body in the ink of the ground it stands on (`currentColor`), so it reads on
 * a company's colour and in both themes, and the antenna's ball in the highlight's lime (`--ng-mark`).
 */
export function NovogentMark({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      className={className}
      data-novogent-mark=""
    >
      <path d={NOVOGENT_MARK.stem} fill="currentColor" />
      <path d={NOVOGENT_MARK.body} fill="currentColor" fillRule="evenodd" />
      <path d={NOVOGENT_MARK.ball} className="fill-mark" />
    </svg>
  );
}
