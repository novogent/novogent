import { folderSearch } from "@novogent/core";
import { createFileRoute } from "@tanstack/react-router";

import { FileView } from "@/components/files/file-view";

export const Route = createFileRoute("/_auth/files/view")({
  validateSearch: folderSearch,
  component: FileRoute,
});

function FileRoute() {
  const { path = "" } = Route.useSearch();
  return <FileView key={path} path={path} />;
}
