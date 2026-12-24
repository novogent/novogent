import { useWelcomeGate } from "@/components/onboarding/gate";
import { HomePane } from "@/components/roster/home-pane";
import { RosterPane } from "@/components/roster/pane";
import { WhatsNewOnUpdate } from "@/components/settings/whats-new";
import { useShell } from "@/components/shell/shell-context";

/** The home: the list of Bots, or beside it on an iPad the Bot the person works with. */
export default function Home() {
  const { wide } = useShell();
  useWelcomeGate();
  return (
    <>
      {wide ? <HomePane /> : <RosterPane />}
      <WhatsNewOnUpdate />
    </>
  );
}
