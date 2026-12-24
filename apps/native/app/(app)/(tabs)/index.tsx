import { HomePane } from "@/components/roster/home-pane";
import { RosterPane } from "@/components/roster/pane";
import { useShell } from "@/components/shell/shell-context";

/** The home: the list of Bots, or beside it on an iPad the Bot the person works with. */
export default function Home() {
  const { wide } = useShell();
  return wide ? <HomePane /> : <RosterPane />;
}
