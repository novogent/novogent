import { filesSearch } from "@novogent/core";
import { useAccessStatus } from "@novogent/core/queries";
import { createFileRoute } from "@tanstack/react-router";

import { WorkSection } from "@/components/board/work-switch";
import { FilesScreen } from "@/components/files/files-screen";
import { HandedOver } from "@/components/files/handed-over";

export const Route = createFileRoute("/_auth/files/")({
  validateSearch: filesSearch,
  component: FilesRoute,
});

/** The working folder, for whoever may use it; anyone else gets the files their Bots handed over. */
function FilesRoute() {
  const search = Route.useSearch();
  const { may, data } = useAccessStatus();
  return (
    <WorkSection>
      {data && !may("files") ? <HandedOver section /> : <FilesScreen search={search} />}
    </WorkSection>
  );
}
