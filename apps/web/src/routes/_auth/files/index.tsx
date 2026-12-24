import { filesSearch } from "@novogent/core";
import { createFileRoute } from "@tanstack/react-router";

import { WorkSection } from "@/components/board/work-switch";
import { FilesScreen } from "@/components/files/files-screen";

export const Route = createFileRoute("/_auth/files/")({
  validateSearch: filesSearch,
  component: FilesRoute,
});

function FilesRoute() {
  return (
    <WorkSection>
      <FilesScreen search={Route.useSearch()} />
    </WorkSection>
  );
}
