import { useLocalSearchParams } from "expo-router";

import { useShowPage } from "@/components/apps/shown-page";

/**
 * A page of a company app's own, `/apps/<name>/<page>`. It draws nothing: the app's screen stays and
 * hands the page to the open frame, so moving between pages never reloads the app.
 */
export default function AppPageRoute() {
  useShowPage(useLocalSearchParams<{ page: string[] }>().page);
  return null;
}
