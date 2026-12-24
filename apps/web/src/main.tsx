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
import { trackLastInput } from "./lib/last-input";
import { startLiveWake } from "./lib/live-wake";
import { routeTree } from "./routeTree.gen";
import { client, orpc, queryClient } from "./utils/orpc";

const api = { client, orpc, tell };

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

startLiveWake();
trackLastInput();
startAppUpdates(router);

/** The way the interface language is written, for the controls that place or step along a line. */
function Written({ children }: { children: React.ReactNode }) {
  const { i18n } = useTranslation();
  return <DirectionProvider direction={directionOf(i18n.language)}>{children}</DirectionProvider>;
}

const rootElement = document.getElementById("app");

if (!rootElement) {
  throw new Error("Root element not found");
}

const language = storedLanguage() ?? pickLanguage(navigator.languages);
const i18n = await createI18n(language);
showLanguage(language);
// The first frame already reads on the clock this browser last knew the person by.
setReaderZone(storedAppearance(browserStorage).timeZone);
onReaderZone(() => reword(i18n));

if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <I18nextProvider i18n={i18n}>
      <Written>
        <RouterProvider router={router} />
      </Written>
    </I18nextProvider>,
  );
}
