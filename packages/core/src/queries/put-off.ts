import { REMOVED_UNTIL, type PutOff } from "@novogent/api/schemas/put-off";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import {
  dateFormat,
  putOffsOf,
  splitPutOff,
  type Away,
  type PutOffs,
  type Standing,
} from "../index.ts";
import { useApi } from "./api.ts";

/** How often what was put off is looked at again for what is back. */
const LOOK_MS = 30_000;

/** A moment to come as the notices about waiting things say it. */
export function useWhenBack(): (ms: number) => string {
  const { i18n } = useTranslation();
  return useMemo(() => {
    const format = dateFormat(i18n.language, {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    return (ms: number) => format.format(ms);
  }, [i18n.language]);
}

/**
 * What the person put off for themselves. `split` parts any list of waiting items into what waits
 * now and what is away, and is worked out again as things come back. Until the list is read, or
 * when it cannot be, everything shows as waiting.
 */
export function usePutOffs(): {
  loading: boolean;
  putOffs: PutOffs;
  now: number;
  split: <T>(
    items: readonly T[],
    standing: (item: T) => Standing,
  ) => { here: T[]; away: Away<T>[] };
} {
  const { orpc } = useApi();
  const list = useQuery({ ...orpc.putOff.list.queryOptions(), meta: { ownErrorState: true } });
  const items = list.data?.items;
  const putOffs = useMemo(() => putOffsOf(items ?? []), [items]);
  const [now, setNow] = useState(() => Date.now());
  // What was removed is back at no time, so it needs no looking.
  const last = Math.max(
    0,
    ...(items ?? []).map(({ until }) => (until === REMOVED_UNTIL ? 0 : until)),
  );
  const ticking = last > now;
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setNow(Date.now()), LOOK_MS);
    return () => clearInterval(timer);
  }, [ticking]);
  return {
    loading: list.isPending,
    putOffs,
    now,
    split: (each, standing) => splitPutOff(each, standing, putOffs, now),
  };
}

/**
 * Puts a waiting item off for the person alone or takes it off their list, each with Undo, and brings
 * one back now. The notice says when it is really back, which is earlier than the time picked when it
 * is due before that, or that what was removed still waits.
 */
export function usePutOff({ key, mark }: Pick<Standing, "key" | "mark">) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const when = useWhenBack();
  const queryKey = orpc.putOff.list.queryKey();
  const keep = (saved: PutOff | null) =>
    queryClient.setQueryData(queryKey, (old: { items: PutOff[] } | undefined) => ({
      items: [...(old?.items ?? []).filter((each) => each.item !== key), ...(saved ? [saved] : [])],
    }));
  const failed = () => tell({ tone: "error", text: t("company.cards.failed") });
  const remove = useMutation({
    mutationFn: () => client.putOff.remove({ item: key }),
    onSuccess: () => keep(null),
    onError: failed,
  });
  const set = useMutation({
    mutationFn: ({ until }: { until: number; said: string }) =>
      client.putOff.set({ item: key, until, mark }),
    onSuccess: (saved, { said }) => {
      keep(saved);
      tell({
        text: said,
        action: {
          label: t("company.cards.undo"),
          onPress: () =>
            void client.putOff
              .remove({ item: key })
              .then(() => keep(null))
              .catch(failed),
        },
      });
    },
    onError: failed,
  });
  return {
    busy: set.isPending || remove.isPending,
    /** `back` is when it is really back. */
    putOff: (until: number, back: number) =>
      set.mutate({ until, said: t("company.cards.postponedToast", { when: when(back) }) }),
    /** Off the person's list until it asks something new; it goes on waiting. */
    removeItem: () => set.mutate({ until: REMOVED_UNTIL, said: t("shell.forYou.later.removed") }),
    bringBack: () => remove.mutate(),
  };
}
