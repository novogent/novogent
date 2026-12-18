import { Outlet, createFileRoute } from "@tanstack/react-router";

/** A Bot's routines (`routines/index.tsx`) and one routine with its runs (`routines/$routineId.tsx`). */
export const Route = createFileRoute("/_auth/bots/$botId/routines")({
  component: Outlet,
});
