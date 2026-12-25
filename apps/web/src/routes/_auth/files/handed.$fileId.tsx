import { createFileRoute } from "@tanstack/react-router";

import { HandedFileView } from "@/components/files/handed-file";

export const Route = createFileRoute("/_auth/files/handed/$fileId")({
  component: HandedFileRoute,
});

function HandedFileRoute() {
  const { fileId } = Route.useParams();
  return <HandedFileView key={fileId} id={fileId} />;
}
