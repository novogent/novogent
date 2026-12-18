import { ThemeProvider as NextThemesProvider } from "next-themes";
import * as React from "react";

import { applyStoredAppearance } from "./settings/preferences";

// next-themes applies the theme in an effect after the first render; this module loads before
// React renders anything, so the stored theme and text size are on <html> for the first frame.
applyStoredAppearance();

export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  // React never runs a script it renders in the browser, and the theme is already applied above,
  // so next-themes' first-paint script is marked as inert data rather than warned about each load.
  return (
    <NextThemesProvider {...props} scriptProps={{ type: "application/json" }}>
      {children}
    </NextThemesProvider>
  );
}

export { useTheme } from "next-themes";
