import type { LocalJob, LocalModel, LocalModelsOverview } from "@novogent/api/schemas/local-models";
import { fitOf, offerOf, progressOf, timeLeftOf, type Fit } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Check, CircleAlert, Ellipsis, Eye, MemoryStick, Trash2 } from "lucide-react";

import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/shell/menu";

import { useFormat } from "./format";

const FIT_TONE: Record<Fit, string> = {
  fits: "bg-success-soft text-ink",
  tight: "bg-warning-soft text-ink",
  tooBig: "bg-fill-2 text-ink-2",
};

export interface RowActions {
  download: (model: LocalModel) => void;
  use: (model: LocalModel) => void;
  pause: (job: LocalJob) => void;
  resume: (job: LocalJob) => void;
  cancel: (job: LocalJob) => void;
  /** What a downloaded model's menu does; a surface that only sets one up leaves it out. */
  downloaded?: { unload: (model: LocalModel) => void; remove: (model: LocalModel) => void };
}

/** A catalog model: what it is, whether it fits this computer, and the one thing it offers now. */
export function LocalModelRow({
  model,
  overview,
  mainName,
  actions,
  busy,
}: {
  model: LocalModel;
  overview: LocalModelsOverview;
  mainName: string;
  actions: RowActions;
  /** A request for this row is on its way. */
  busy: boolean;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const fit = fitOf(model);
  const offer = offerOf(model, overview);
  const can = overview.canChange;

  return (
    <li data-model={model.id} className="px-4 py-3.5 not-first:separator-t">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-body font-medium">{model.name}</span>
            {model.recommended ? (
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-caption font-medium text-accent">
                {t("localModels.recommended")}
              </span>
            ) : null}
          </p>
          {model.description ? (
            <p className="mt-0.5 text-footnote text-pretty text-ink-2" lang="en">
              {model.description}
            </p>
          ) : null}
          <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-caption">
            <span className={`rounded-full px-2 py-0.5 font-medium ${FIT_TONE[fit]}`}>
              {fit === "fits" ? (
                <Check
                  className="me-0.5 inline size-3 -translate-y-px"
                  strokeWidth={3}
                  aria-hidden
                />
              ) : null}
              {t(`localModels.${fit}`)}
            </span>
            <span className="rounded-full bg-fill-2 px-2 py-0.5 text-ink-2 tabular-nums">
              {format.bytes(model.sizeBytes)}
            </span>
            {model.context ? (
              <span className="rounded-full bg-fill-2 px-2 py-0.5 text-ink-2">
                {t("localModels.context", { size: model.context })}
              </span>
            ) : null}
            {model.vision ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-fill-2 px-2 py-0.5 text-ink-2">
                <Eye className="size-3" aria-hidden />
                {t("localModels.vision")}
              </span>
            ) : null}
            {model.loaded ? (
              <span className="rounded-full bg-fill-2 px-2 py-0.5 text-ink-2">
                {t("localModels.inMemory")}
              </span>
            ) : null}
          </p>
          {fit === "tight" && offer.kind === "download" ? (
            <p className="mt-1.5 text-footnote text-ink-2">{t("localModels.tightNote")}</p>
          ) : null}
          {offer.kind === "tooBig" ? (
            <p className="mt-1.5 text-footnote text-ink-2">{t("localModels.tooBigNote")}</p>
          ) : null}
          {offer.kind === "needsNewerEngine" ? (
            <p className="mt-1.5 text-footnote text-ink-2">{t("localModels.needsEngine")}</p>
          ) : null}
          {offer.kind === "failed" && offer.job.error ? (
            <p className="mt-1.5 flex items-start gap-1.5 text-footnote text-ink">
              <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-danger" aria-hidden />
              {t(`localModels.error.${offer.job.error}`)}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2 pt-0.5">
          {offer.kind === "download" || offer.kind === "failed" ? (
            can ? (
              <Button
                size="sm"
                variant="primary"
                disabled={busy}
                onClick={() => actions.download(model)}
                data-action="download"
              >
                {offer.kind === "failed" ? t("localModels.retry") : t("localModels.download")}
                <span className="sr-only"> {model.name}</span>
              </Button>
            ) : null
          ) : offer.kind === "use" ? (
            can ? (
              <Button
                size="sm"
                variant="primary"
                disabled={busy}
                onClick={() => actions.use(model)}
                data-action="use"
              >
                {t("localModels.use", { name: mainName })}
                <span className="sr-only"> {model.name}</span>
              </Button>
            ) : null
          ) : offer.kind === "inUse" ? (
            <span className="flex items-center gap-1 text-footnote font-medium text-ink-2">
              <Check className="size-3.5 text-success" strokeWidth={3} aria-hidden />
              {t("localModels.inUse")}
            </span>
          ) : offer.kind === "switching" ? (
            <span className="text-footnote text-shimmer">{t("localModels.switching")}</span>
          ) : null}
          {can && actions.downloaded && (offer.kind === "use" || offer.kind === "inUse") ? (
            <Menu>
              <MenuTrigger
                render={
                  <IconButton
                    data-action="model-options"
                    disabled={busy}
                    label={t("localModels.options", { name: model.name })}
                  />
                }
              >
                <Ellipsis aria-hidden />
              </MenuTrigger>
              <MenuContent align="end">
                {model.loaded ? (
                  <MenuItem
                    data-action="unload-model"
                    icon={<MemoryStick aria-hidden />}
                    onClick={() => actions.downloaded?.unload(model)}
                  >
                    {t("localModels.unload")}
                  </MenuItem>
                ) : null}
                <MenuItem
                  data-action="remove-model"
                  icon={<Trash2 aria-hidden />}
                  onClick={() => actions.downloaded?.remove(model)}
                >
                  {t("localModels.remove")}
                </MenuItem>
              </MenuContent>
            </Menu>
          ) : null}
        </div>
      </div>
      {offer.kind === "downloading" || offer.kind === "paused" ? (
        <Progress
          job={offer.job}
          name={model.name}
          canChange={can}
          busy={busy}
          onPause={() => actions.pause(offer.job)}
          onResume={() => actions.resume(offer.job)}
          onCancel={() => actions.cancel(offer.job)}
        />
      ) : null}
    </li>
  );
}

/** A download's bar, what is left of it, and its controls. */
export function Progress({
  job,
  name,
  canChange,
  busy,
  onPause,
  onResume,
  onCancel,
}: {
  job: LocalJob;
  name: string;
  canChange: boolean;
  busy: boolean;
  onPause: () => void;
  onResume: () => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const fraction = progressOf(job);
  const percent = fraction === null ? "" : format.percent(fraction);
  const left = timeLeftOf(job.etaSeconds);
  const paused = job.status === "paused";
  const status = paused
    ? t("localModels.paused", { percent })
    : fraction === null
      ? t("localModels.preparing")
      : t("localModels.downloading", { percent });
  const eta = paused
    ? t("localModels.pausedNote")
    : !left
      ? ""
      : left.kind === "underMinute"
        ? t("localModels.underMinute")
        : left.kind === "minutes"
          ? t("localModels.minutesLeft", { count: left.count })
          : t("localModels.hoursLeft", { count: left.count });

  return (
    <div className="mt-3">
      <div
        role="progressbar"
        aria-label={t("localModels.progressLabel", { name })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={fraction === null ? undefined : Math.round(fraction * 100)}
        aria-valuetext={status}
        className="h-1.5 overflow-hidden rounded-full bg-fill-2"
      >
        <div
          className={`h-full origin-left rtl:origin-right rounded-full transition-transform duration-500 ease-out ${paused ? "bg-ink-3" : "bg-accent"}`}
          style={{ transform: `scaleX(${fraction ?? 0.03})` }}
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="min-w-0 flex-1 text-footnote text-ink-2 tabular-nums" aria-live="polite">
          {status}
          {eta ? <span> · {eta}</span> : null}
        </p>
        {canChange ? (
          <div className="flex shrink-0 gap-2">
            {paused ? (
              <Button
                size="sm"
                variant="primary"
                disabled={busy || !job.canResume}
                onClick={onResume}
              >
                {t("localModels.resume")}
              </Button>
            ) : job.canPause ? (
              <Button size="sm" disabled={busy} onClick={onPause}>
                {t("localModels.pause")}
              </Button>
            ) : null}
            {onCancel ? (
              <Button size="sm" disabled={busy} onClick={onCancel}>
                {t("localModels.cancel")}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
