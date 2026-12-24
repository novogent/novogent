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

/** The working folder, an owner's; anyone else gets the files their Bots handed over to them. */
function FilesRoute() {
  const search = Route.useSearch();
  const { owner, data } = useAccessStatus();
  return (
    <WorkSection>
      {data && !owner ? <HandedOver section /> : <FilesScreen search={search} />}
    </WorkSection>
  );
}
