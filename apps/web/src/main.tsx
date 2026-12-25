import "@fontsource-variable/inter";

import { onReaderZone, setReaderZone, storedAppearance } from "@novogent/core";
import { ApiProvider } from "@novogent/core/queries";
import {
  createI18n,
  directionOf,
  I18nextProvider,
  pickLanguage,
  reword,
  useTranslation,
} from "@novogent/i18n";
import { DirectionProvider } from "@novogent/ui/components/direction";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import ReactDOM from "react-dom/client";

import Loader from "./components/loader";
import { tell } from "./components/query-errors";
import { NoPage, RouteError } from "./components/route-error";
import { browserStorage } from "./components/shell/browser";
import { showLanguage, storedLanguage } from "./components/settings/preferences";
import { startAppUpdates } from "./lib/app-update";
import { deviceStorage } from "./lib/device-storage";
import { trackLastInput } from "./lib/last-input";
import { startLiveWake } from "./lib/live-wake";
import { startNetwork } from "./lib/network";
import { routeTree } from "./routeTree.gen";
import { client, orpc, queryClient } from "./utils/orpc";

const api = { client, orpc, tell, storage: deviceStorage() };

const router = createRouter({
  routeTree,
  defaultPreload: "intent",
  scrollRestoration: true,
  defaultPendingComponent: () => <Loader />,
  defaultErrorComponent: RouteError,
  defaultNotFoundComponent: NoPage,
  context: { orpc, queryClient },
  Wrap: function WrapComponent({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <ApiProvider value={api}>{children}</ApiProvider>
      </QueryClientProvider>
    );
  },
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

/** The way the interface language is written, for the controls that place or step along a line. */
function Written({ children }: { children: React.ReactNode }) {
  const { i18n } = useTranslation();
  return <DirectionProvider direction={directionOf(i18n.language)}>{children}</DirectionProvider>;
}

async function start(rootElement: HTMLElement): Promise<void> {
  startNetwork();
  startLiveWake();
  trackLastInput();
  startAppUpdates(router);

  const language = storedLanguage() ?? pickLanguage(navigator.languages);
  const i18n = await createI18n(language);
  showLanguage(language);
  // The first frame already reads on the clock this browser last knew the person by.
  setReaderZone(storedAppearance(browserStorage).timeZone);
  onReaderZone(() => reword(i18n));

  ReactDOM.createRoot(rootElement).render(
    <I18nextProvider i18n={i18n}>
      <Written>
        <RouterProvider router={router} />
      </Written>
    </I18nextProvider>,
  );
}

const rootElement = document.getElementById("app");

if (!rootElement) {
  throw new Error("Root element not found");
}

// The development server runs this file again when it changes. The page is claimed before anything
// is waited for, or a second run during the first one's wait draws the whole app twice.
if (!rootElement.dataset.started) {
  rootElement.dataset.started = "true";
  await start(rootElement);
}
