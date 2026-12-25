// Novogent's own, copied from packages/ui/src/components/button.tsx by `pnpm app-kit`.
import { cn } from "./lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps, ReactNode } from "react";

import { Spinner } from "./spinner";

/**
 * Every button's look, for a `<button>` (`Button`) and for a link or a menu trigger that has to look
 * like one (`className={buttonVariants({ variant, size })}`). Every size is a pill and follows the
 * density (design system 4.1): `sm` 32 px inside rows under a finger and 28 px for a mouse (its
 * target reaches 44 px), `md` 44 or 32 px, `lg` 50 or 36 px for a screen's one main action, full
 * width, and `form` the same under a finger and only as wide as its words for a mouse, for a form
 * that is one part of a page.
 */
export const buttonVariants = cva(
  // Raised under the focus, so a neighbour closer than the ring does not cover it.
  "pressable focus-visible:z-1 inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap select-none disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        /** The one main action: the ink, solid. */
        primary: "bg-accent text-accent-ink shadow-field hover:bg-accent-hover",
        /** Every other labelled action: a faint grey fill with no edge, a step darker under the pointer. */
        secondary: "bg-fill-1 text-ink hover:bg-fill-2 data-popup-open:bg-fill-2",
        /** A text action beside a main one (Not now, Skip). */
        quiet: "text-ink-2 hover:bg-fill-2 hover:text-ink data-popup-open:bg-fill-2",
        /** A text action in the accent, as in a bar (Edit, Done). */
        accent: "text-accent hover:bg-accent-soft data-popup-open:bg-accent-soft",
        /** The press that destroys, as a confirmation's own button: solid, so it reads 4.5:1. */
        danger: "bg-danger text-danger-ink hover:bg-danger/88",
        /** A press toward a destructive end that a confirmation or an undo follows (Remove, Revoke). */
        quietDanger: "text-danger hover:bg-danger-soft data-popup-open:bg-danger-soft",
      },
      size: {
        sm: "relative h-control-sm px-3 text-footnote before:absolute before:-inset-y-2 before:inset-x-0 [&_svg]:size-4",
        md: "h-control-md px-4 text-subhead [&_svg]:size-4",
        lg: "h-control-lg w-full px-5 text-body [&_svg]:size-4.5",
        form: "h-control-lg w-full px-5 text-body compact:h-control-md compact:w-auto compact:min-w-24 compact:text-subhead not-first-of-type:compact:ms-2 [&_svg]:size-4.5",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export type ButtonVariants = VariantProps<typeof buttonVariants>;

/**
 * A button with words. `busy` keeps it pressed-looking and unpressable while its action runs, with
 * a spinner in place of its icon; `type` defaults to `button`, so a form submits only on purpose.
 */
export function Button({
  variant,
  size,
  busy = false,
  icon,
  className,
  children,
  type = "button",
  disabled,
  ...props
}: ComponentProps<"button"> &
  ButtonVariants & {
    busy?: boolean;
    /** An icon before the words; the spinner takes its place while `busy`. */
    icon?: ReactNode;
  }) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    >
      {busy ? <Spinner /> : icon}
      {children}
    </button>
  );
}

/**
 * A round button holding one icon. `sm` (32 or 28 px) reaches 44 px with an invisible margin, so it
 * fits a dense bar and still meets a finger; `md` is 44 or 32 px and `lg` 44 or 36 px.
 */
export const iconButtonVariants = cva(
  // Raised under the focus, so a neighbour closer than the ring does not cover it.
  "pressable relative focus-visible:z-1 inline-grid shrink-0 place-items-center rounded-full select-none disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        quiet:
          "text-ink-2 hover:bg-fill-2 hover:text-ink data-popup-open:bg-fill-2 data-popup-open:text-ink",
        accent: "text-accent hover:bg-accent-soft data-popup-open:bg-accent-soft",
        filled: "bg-fill-2 text-ink hover:bg-fill-3 data-popup-open:bg-fill-3",
        /** A faint grey disc on a white card: a sheet's or a panel's close. */
        soft: "bg-fill-1 text-ink hover:bg-fill-2 data-popup-open:bg-fill-2",
        primary: "bg-accent text-accent-ink shadow-field hover:bg-accent-hover",
        /** A white disc on the grey ground: Back and the actions of a page's bar. */
        raised:
          "bg-elevated text-ink shadow-card hover:bg-elevated-hover data-popup-open:bg-elevated-hover",
      },
      size: {
        sm: "size-control-sm before:absolute before:-inset-2 [&_svg]:size-4",
        md: "size-control-md [&_svg]:size-4.5",
        lg: "size-11 compact:size-9 [&_svg]:size-5",
      },
    },
    defaultVariants: { variant: "quiet", size: "lg" },
  },
);

export type IconButtonVariants = VariantProps<typeof iconButtonVariants>;

/** An icon-only button: `label` is its accessible name and its tooltip. */
export function IconButton({
  label,
  variant,
  size,
  className,
  type = "button",
  ...props
}: Omit<ComponentProps<"button">, "aria-label" | "title"> &
  IconButtonVariants & { label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(iconButtonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

/**
 * A page's main action as the boards draw it beside the large title: the ink pill with its words
 * and, at its end, a lime disc holding the icon. A link takes `mainActionClass` with a
 * `MainActionIcon` after its words.
 */
export const mainActionClass =
  "pressable inline-flex h-11 shrink-0 items-center gap-3 rounded-full bg-accent ps-4.5 pe-1.25 text-subhead font-medium whitespace-nowrap text-accent-ink shadow-field select-none hover:bg-accent-hover disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 compact:text-title";

/** The lime disc at the end of a main action. */
export function MainActionIcon({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="grid size-8.5 shrink-0 place-items-center rounded-full bg-highlight text-highlight-ink [&_svg]:size-4.5 [&_svg]:stroke-[2.2]"
    >
      {children}
    </span>
  );
}

/** A page's main action as a `<button>`: its words, then `icon` on the lime disc. */
export function MainAction({
  icon,
  className,
  children,
  type = "button",
  ...props
}: ComponentProps<"button"> & { icon: ReactNode }) {
  return (
    <button type={type} className={cn(mainActionClass, className)} {...props}>
      {children}
      <MainActionIcon>{icon}</MainActionIcon>
    </button>
  );
}
