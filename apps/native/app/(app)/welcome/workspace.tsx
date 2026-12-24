import { useWorkspaceOwner } from "@novogent/core/queries";
import { Redirect } from "expo-router";

import { WorkspaceStep } from "@/components/onboarding/workspace-step";
import { swap } from "@/lib/go";

/** A new workspace on this server, for the owner of its first one; anyone else has no list here. */
export default function WorkspaceScreen() {
  const list = useWorkspaceOwner();
  if (list.data === null) return <Redirect href="/" />;
  return <WorkspaceStep onBack={() => swap("/settings/server")} />;
}
