import type { Routine } from "@novogent/api/schemas/routines";
import {
  describeMoment,
  describeNext,
  describeSchedule,
  type Say,
  type Wording,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useEffect, useState } from "react";

/** The shared routine wording (`packages/core`) in this screen's language, refreshed every minute. */
export function useRoutineWords() {
  const { t, i18n } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const say: Say = (key, values) => (values ? t(key, values) : t(key));
  const words: Wording = { say, locale: i18n.language, now };
  return {
    words,
    now,
    schedule: (routine: Pick<Routine, "schedule" | "timezone" | "nextRunAt">) =>
      describeSchedule(routine, words),
    next: (routine: Pick<Routine, "schedule" | "nextRunAt">) =>
      routine.nextRunAt === null ? null : describeNext(routine.nextRunAt, routine.schedule, words),
    moment: (at: number, withTime = true) => describeMoment(at, words, withTime),
    /** The routine's name; a company review keeping Novogent's name reads in the person's language. */
    name: (routine: Pick<Routine, "name" | "review">) =>
      routine.review ? t(`company.reports.kind.${routine.review}`) : routine.name,
  };
}

/** The sentence for a refused or failed change: Hermes's own reason when it gave one. */
export function useFailureText() {
  const { t } = useTranslation();
  return (error: unknown, fallback: string) => {
    if (error instanceof ORPCError && error.code === "ROUTINE_REFUSED") {
      const data: unknown = error.data;
      const reason =
        data && typeof data === "object" && "reason" in data && typeof data.reason === "string"
          ? data.reason
          : "";
      return reason ? t("routines.refused", { reason }) : t("routines.refusedPlain");
    }
    return fallback;
  };
}
