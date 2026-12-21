import { runRoutineAction } from "./ability-dispatch";
import { BindingError } from "./bindings";
import { directoryParts, type CompanySource } from "./installations";
import { reviewOf, REVIEWS } from "./reports";

/** At startup only reword existing reviews. No policy change means no move or creation. */
export async function rewordReviews(source: CompanySource) {
  for (const part of await directoryParts(source)) {
    if (!part.current) continue;
    for (const bot of part.bots) {
      const listed = await runRoutineAction(source, bot.id, { op: "list" });
      if (listed.op !== "list") throw new BindingError("unreachable");
      for (const { job } of listed.value.jobs) {
        const kind = reviewOf(job);
        const review = REVIEWS.find((item) => item.kind === kind);
        if (!review || job.prompt === review.prompt) continue;
        const updated = await runRoutineAction(source, bot.id, {
          op: "update",
          routineId: job.id,
          instruction: review.prompt,
        });
        if (updated.op !== "update" || updated.value.job.id !== job.id)
          throw new BindingError("mismatch");
      }
    }
  }
}
