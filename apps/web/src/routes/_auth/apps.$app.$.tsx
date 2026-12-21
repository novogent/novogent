import { createFileRoute } from "@tanstack/react-router";

// A page of a company app's own, `/apps/<name>/<page>`. It draws nothing: the app's screen above it
// stays mounted and hands the page to the open frame, so moving between pages never reloads the app.
export const Route = createFileRoute("/_auth/apps/$app/$")({});
