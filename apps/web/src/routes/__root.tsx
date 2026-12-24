import { useTranslation } from "@novogent/i18n";
import { Toaster } from "@novogent/ui/components/sonner";
import type { QueryClient } from "@tanstack/react-query";
import { HeadContent, Outlet, createRootRouteWithContext } from "@tanstack/react-router";

import { QueryErrors } from "@/components/query-errors";
import { PullToRefresh } from "@/components/shell/pull-to-refresh";
import { TitleStrip } from "@/components/shell/title-bar";
import { ThemeProvider } from "@/components/theme-provider";
import { UiWordsProvider } from "@/components/ui-words";
import { useDesktopLook } from "@/lib/desktop";
import type { orpc } from "@/utils/orpc";

import "../index.css";

export interface RouterAppContext {
  orpc: typeof orpc;
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterAppContext>()({
  component: RootComponent,
  head: () => ({
    meta: [
      {
        title: "Novogent",
      },
    ],
    links: [
      {
        rel: "icon",
        href: "/favicon.ico",
      },
    ],
  }),
});

/** Inside the theme provider, whose resolved theme it reports. */
function DesktopLook() {
  useDesktopLook();
  return null;
}

function RootComponent() {
  const { t } = useTranslation();
  return (
    <>
      <HeadContent />
      <meta name="description" content={t("app.tagline")} />
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        disableTransitionOnChange
        storageKey="novogent-theme"
      >
        <UiWordsProvider>
          <DesktopLook />
          <TitleStrip />
          <Outlet />
          <PullToRefresh />
          {/* On a phone a toast stands over the message field and the tab bar, never on them. */}
          <Toaster mobileOffset={{ bottom: "calc(env(safe-area-inset-bottom) + 7.5rem)" }} />
          <QueryErrors />
        </UiWordsProvider>
      </ThemeProvider>
    </>
  );
}
