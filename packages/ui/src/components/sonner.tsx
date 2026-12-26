"use client";

import { useToastLayer } from "@novogent/ui/hooks/use-toast-layer";
import { cn } from "@novogent/ui/lib/utils";
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { createPortal } from "react-dom";
import { Toaster as Sonner, type ToasterProps } from "sonner";

// Sonner's own sheet sits outside the layers and draws a faint shadow where the app has its ring.
const RING =
  "focus-visible:outline-2! focus-visible:outline-offset-2! focus-visible:outline-focus-ring! focus-visible:outline-solid!";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();
  const layer = useToastLayer();

  return createPortal(
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--ng-elevated)",
          "--normal-text": "var(--ng-ink)",
          "--normal-border": "var(--ng-line-strong)",
          "--border-radius": "0.75rem",
          fontFamily: "var(--font-sans)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: cn("text-subhead shadow-float", RING),
          actionButton: RING,
          cancelButton: RING,
          closeButton: RING,
        },
      }}
      {...props}
    />,
    layer,
  );
};

export { Toaster };
