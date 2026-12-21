import { createFileRoute } from "@tanstack/react-router";

// A company app's home, `/apps/<name>`. Without it the page splat beside it, which also matches no
// segments, would claim the home's address, and every link to the home would resolve elsewhere.
export const Route = createFileRoute("/_auth/apps/$app/")({});
