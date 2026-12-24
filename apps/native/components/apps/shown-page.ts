import { appPagePathSchema } from "@novogent/api/schemas/apps";
import { createContext, useContext, useEffect } from "react";

/** Tells an app's screen which of the app's pages its address names. */
export const ShownPageContext = createContext<(page: string) => void>(() => undefined);

/**
 * The page of an app its address names, for the app's screen above it. An address that names no page
 * opens the app's home.
 */
export function useShowPage(segments: string | readonly string[] | undefined): void {
  const show = useContext(ShownPageContext);
  const path = typeof segments === "string" ? segments : (segments ?? []).join("/");
  const page = appPagePathSchema.safeParse(path.replace(/\/+$/, "")).data ?? "";
  useEffect(() => show(page), [show, page]);
}
