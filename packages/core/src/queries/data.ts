import type { DatasetView } from "@novogent/api/schemas/data";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { useApi } from "./api.ts";
import type { NameOfBot } from "./decisions.ts";

/** A dataset ages with nothing changing, so an open page asks again. */
const REFRESH_MS = 5 * 60_000;

/** The data the company relies on, apart by whether it is out of date, and the one a sheet shows. */
export function useDataPage() {
  const { orpc } = useApi();
  const list = useQuery({
    ...orpc.data.list.queryOptions(),
    refetchInterval: REFRESH_MS,
    meta: { ownErrorState: true },
  });
  const [open, setOpen] = useState(false);
  // Kept while the sheet closes, so its content does not vanish first.
  const [shown, setShown] = useState<string | null>(null);
  const rows = list.data ?? [];
  return {
    list,
    groups: ([true, false] as const)
      .map((stale) => ({ stale, rows: rows.filter((row) => row.stale === stale) }))
      .filter((group) => group.rows.length > 0),
    dataset: rows.find((row) => row.id === shown) ?? null,
    open,
    setOpen,
    show: (dataset: DatasetView) => {
      setShown(dataset.id);
      setOpen(true);
    },
  };
}

/** A dataset's words in a list: who keeps it, when it was last right and what goes on with it. */
export function useDatasetLine(botName: NameOfBot, time: (at: number, now: number) => string) {
  const { t } = useTranslation();
  return (dataset: DatasetView) => ({
    subtitle: t("data.line", {
      bot: botName(dataset.keeper),
      when: time(dataset.freshAt, Date.now()),
    }),
    detail: dataset.asked ? t("data.asked") : dataset.found ? undefined : t("data.missing"),
  });
}

const DAY = 24;
/** The ages offered; a Bot may have set another, which then stands among them. */
const AGES = [DAY, 3 * DAY, 7 * DAY, 30 * DAY];

/** What a person changes of a dataset: who keeps it, how old it may get and what wakes its Bot. */
export function useDatasetForm(dataset: DatasetView, onDone: () => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [keeper, setKeeper] = useState(dataset.keeper);
  const [validHours, setValidHours] = useState(dataset.validHours);
  const [wakes, setWakes] = useState(dataset.wakes);
  const done = (text: string) => {
    void queryClient.invalidateQueries({ queryKey: orpc.data.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
    tell({ tone: "success", text });
    onDone();
  };
  const save = useMutation({
    mutationFn: () => {
      const { id, title, about, file, app, source } = dataset;
      return client.data.save({
        id,
        title,
        about,
        file,
        app,
        source,
        keeper,
        validHours,
        wakes,
      });
    },
    onSuccess: () => done(t("data.saved")),
  });
  const remove = useMutation({
    mutationFn: () => client.data.remove({ id: dataset.id }),
    onSuccess: () => done(t("data.removed")),
  });
  const failed = save.error ?? remove.error;
  const age = (hours: number) =>
    hours % DAY === 0
      ? t("data.sheet.days", { count: hours / DAY })
      : t("data.sheet.hours", { count: hours });
  const ages = [...new Set([...AGES, ...(dataset.validHours ? [dataset.validHours] : [])])].sort(
    (a, b) => a - b,
  );
  return {
    place: dataset.file
      ? t("data.sheet.file", { file: dataset.file })
      : dataset.app
        ? t("data.sheet.app", { app: dataset.app })
        : t("data.sheet.outside"),
    keeper,
    setKeeper,
    /** The age as a choice's value; empty for data that does not age. */
    valid: validHours === null ? "" : String(validHours),
    setValid: (value: string) => setValidHours(value === "" ? null : Number(value)),
    ages: [
      ...ages.map((hours) => ({ value: String(hours), label: age(hours) })),
      { value: "", label: t("data.sheet.never") },
    ],
    wakes,
    setWakes,
    /** Only a place Novogent can look at shows when somebody changes it. */
    mayWake: dataset.file !== null || dataset.app !== null,
    failure: failed
      ? t((failed as { code?: unknown }).code === "NOT_FOUND" ? "data.gone" : "data.failed")
      : null,
    changed:
      keeper !== dataset.keeper || validHours !== dataset.validHours || wakes !== dataset.wakes,
    busy: save.isPending || remove.isPending,
    saving: save.isPending,
    removing: remove.isPending,
    save: () => save.mutate(),
    remove: () => remove.mutate(),
  };
}
