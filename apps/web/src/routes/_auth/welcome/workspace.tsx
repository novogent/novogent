import { useWorkspaceOwner } from "@novogent/core/queries";
import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";

import { WorkspaceStep } from "@/components/onboarding/workspace-step";

export const Route = createFileRoute("/_auth/welcome/workspace")({
  component: WorkspaceScreen,
});

/** A new workspace on this server, for the owner of its first one; anyone else has no list here. */
function WorkspaceScreen() {
  const navigate = useNavigate();
  const list = useWorkspaceOwner();
  if (list.data === null) return <Navigate to="/" replace />;
  return (
    <WorkspaceStep
      onBack={() => void navigate({ to: "/settings/server", hash: "workspaces", replace: true })}
    />
  );
}
