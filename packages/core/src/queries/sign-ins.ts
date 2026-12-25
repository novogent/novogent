import type { ComputerSignIn } from "@novogent/api/schemas/computer";
import { joinList, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { dateFormat } from "../reader-clock.ts";
import { useApi } from "./api.ts";

const ADDRESSES_SHOWN = 5;

/**
 * The websites a Bot's browser is signed in to and signing it out of one. `sites` is undefined until
 * they are read, and null when this Bot's browser keeps no sign-ins, so a page shows nothing then.
 */
export function useSignIns(botId: string) {
  const { t, i18n } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const input = { botId };
  const list = useQuery({
    ...orpc.computer.signIns.queryOptions({ input }),
    meta: { ownErrorState: true },
    // A sign-out that waits is done when the Bot next browses, which nothing tells this page.
    refetchInterval: (query) =>
      query.state.data?.sites.some((each) => each.waiting) ? 10_000 : false,
  });
  const failed = () => tell({ tone: "error", text: t("passwords.signIns.failed") });
  const out = useMutation(
    orpc.computer.signOut.mutationOptions({
      onSuccess: ({ state }, { site }) =>
        tell({
          text: t(state === "waiting" ? "passwords.signIns.willEnd" : "passwords.signIns.ended", {
            site,
          }),
        }),
      onError: failed,
      onSettled: () => queryClient.invalidateQueries({ queryKey: orpc.computer.signIns.key() }),
    }),
  );
  const day = dateFormat(i18n.language, { dateStyle: "medium" });

  return {
    list,
    sites: list.data && (list.data.kept ? list.data.sites : null),
    details: (each: ComputerSignIn): string =>
      each.waiting
        ? t("passwords.signIns.waiting")
        : t(`passwords.signIns.by.${each.how}`, { day: day.format(each.at) }),
    /** The addresses that are signed out with this one, or null when it stands alone. */
    along: (each: ComputerSignIn): string | null => {
      if (each.also.length === 0) return null;
      const sites = joinList(each.also.slice(0, ADDRESSES_SHOWN), i18n.language);
      const more = each.also.length - ADDRESSES_SHOWN;
      return more > 0
        ? t("passwords.signIns.alongMore", { sites, count: more })
        : t("passwords.signIns.along", { sites });
    },
    signOut: (site: string) => out.mutate({ botId, site }),
    ending: out.isPending ? out.variables.site : null,
  };
}
