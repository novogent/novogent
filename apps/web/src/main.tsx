import "@fontsource-variable/inter";

import { createI18n, I18nextProvider, pickLanguage } from "@novogent/i18n";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import ReactDOM from "react-dom/client";

import Loader from "./components/loader";
import { RouteError } from "./components/route-error";
import { storedLanguage } from "./components/settings/preferences";
import { startAppUpdates } from "./lib/app-update";
import { trackLastInput } from "./lib/last-input";
import { startLiveWake } from "./lib/live-wake";
import { routeTree } from "./routeTree.gen";
import { orpc, queryClient } from "./utils/orpc";

const router = createRouter({
  routeTree,
  defaultPreload: "intent",
  scrollRestoration: true,
  defaultPendingComponent: () => <Loader />,
  defaultErrorComponent: RouteError,
  context: { orpc, queryClient },
  Wrap: function WrapComponent({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  },
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

startLiveWake();
trackLastInput();
startAppUpdates(router);

const rootElement = document.getElementById("app");

if (!rootElement) {
  throw new Error("Root element not found");
}

const i18n = await createI18n(storedLanguage() ?? pickLanguage(navigator.languages));
document.documentElement.lang = i18n.language;

if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <I18nextProvider i18n={i18n}>
      <RouterProvider router={router} />
    </I18nextProvider>,
  );
}
