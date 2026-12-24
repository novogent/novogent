import { createFileRoute } from "@tanstack/react-router";

import { BotRoutines } from "@/components/routines/bot-routines";
import { RoutineDetail } from "@/components/routines/routine-detail";
import { useTwoPanesBesideRoster } from "@/components/shell/browser";

export const Route = createFileRoute("/_auth/bots/$botId/routines/$routineId")({
  component: RoutineRoute,
});

/** The routine beside its Bot's other routines where the window has room, else on its own page. */
function RoutineRoute() {
  const { botId, routineId } = Route.useParams();
  const split = useTwoPanesBesideRoster();
  return split ? (
    <BotRoutines botId={botId} routineId={routineId} adding={false} />
  ) : (
    <RoutineDetail botId={botId} routineId={routineId} />
  );
}
