import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import { orpc } from "@/utils/orpc";

function useChart() {
  return useQuery({ ...orpc.organization.chart.queryOptions(), meta: { ownErrorState: true } });
}

/**
 * Who works at the company, "7 Bots · 3 people", from its organization chart; null until the chart
 * is read. Each count is pluralized on its own, so one person reads "1 person".
 */
export function useHeadcount(): string | null {
  const { t } = useTranslation();
  const chart = useChart();
  if (!chart.data) return null;
  const people = chart.data.members.filter((member) => member.kind === "person").length;
  return t("company.headcount", {
    bots: t("company.botCount", { count: chart.data.members.length - people }),
    people: t("company.peopleCount", { count: people }),
  });
}

/**
 * Who works at the company as a phrase, "7 Bots, 3 people", or people first where the chart leads
 * with them; null until the chart is read.
 */
export function useCounts(peopleFirst = false): string | null {
  const { t } = useTranslation();
  const chart = useChart();
  if (!chart.data) return null;
  const people = chart.data.members.filter((member) => member.kind === "person").length;
  const counts = {
    bots: t("company.botCount", { count: chart.data.members.length - people }),
    people: t("company.peopleCount", { count: people }),
  };
  return peopleFirst ? t("company.countsPeopleFirst", counts) : t("company.counts", counts);
}

/**
 * What the company calls a person under their name: their title on the organization chart, else
 * "Owner" for an owner of the installation; null for anyone else and until the chart is read.
 */
export function useMemberTitle(userId: string | undefined): string | null {
  const { t } = useTranslation();
  const chart = useChart();
  const member = chart.data?.members.find((each) => each.kind === "person" && each.ref === userId);
  if (!member) return null;
  return member.title ?? (member.superadmin ? t("company.organization.owner") : null);
}
