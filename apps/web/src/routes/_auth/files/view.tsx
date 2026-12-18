import { createFileRoute } from "@tanstack/react-router";

import { FileView } from "@/components/files/file-view";
import { folderSearch } from "@/components/files/search";

export const Route = createFileRoute("/_auth/files/view")({
  validateSearch: folderSearch,
  component: FileRoute,
});

function FileRoute() {
  const { path = "" } = Route.useSearch();
  return <FileView key={path} path={path} />;
}
