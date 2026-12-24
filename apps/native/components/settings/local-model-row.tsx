import type { LocalJob, LocalModel, LocalModelsOverview } from "@novogent/api/schemas/local-models";
import { type Fit, fitOf, offerOf } from "@novogent/core";
import { useJobWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Menu, type MenuAction } from "@novogent/ui-native/components/select";
import { Text } from "@novogent/ui-native/components/text";
import {
  Check,
  CircleAlert,
  Ellipsis,
  Eye,
  type LucideIcon,
  MemoryStick,
  Trash2,
} from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

import { useFormat } from "./format";

const FIT_BOX: Record<Fit, string> = {
  fits: "bg-success-soft",
  tight: "bg-warning-soft",
  tooBig: "bg-fill-2",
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

function Chip({
  children,
  icon,
  box = "bg-fill-2",
}: {
  children: string;
  icon?: LucideIcon;
  box?: string;
}) {
  return (
    <View className={`flex-row items-center gap-1 rounded-full px-2 py-0.5 ${box}`}>
      {icon ? <Icon icon={icon} size={12} tone="ink-2" /> : null}
      <Text size="caption" tone={box === "bg-fill-2" ? "ink-2" : "ink"} className="shrink">
        {children}
      </Text>
    </View>
  );
}

const Aside = ({ children }: { children: ReactNode }) => (
  <Text size="footnote" tone="ink-2">
    {children}
  </Text>
);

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
  const [menu, setMenu] = useState(false);
  const fit = fitOf(model);
  const offer = offerOf(model, overview);
  const can = overview.canChange;
  const { downloaded } = actions;
  const press =
    !can || (offer.kind !== "download" && offer.kind !== "failed" && offer.kind !== "use")
      ? null
      : offer.kind === "use"
        ? {
            id: "use",
            label: t("localModels.use", { name: mainName }),
            run: () => actions.use(model),
          }
        : {
            id: "download",
            label: t(offer.kind === "failed" ? "localModels.retry" : "localModels.download"),
            run: () => actions.download(model),
          };
  const options: MenuAction[] = downloaded
    ? [
        ...(model.loaded
          ? [
              {
                label: t("localModels.unload"),
                icon: MemoryStick,
                onPress: () => downloaded.unload(model),
              },
            ]
          : []),
        {
          label: t("localModels.remove"),
          icon: Trash2,
          danger: true,
          onPress: () => downloaded.remove(model),
        },
      ]
    : [];

  return (
    <View testID={`model-${model.id}`} className="gap-2.5 px-4 py-3.5">
      <View className="flex-row items-start gap-2">
        <View className="flex-1 gap-1">
          <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
            <Text strong className="shrink">
              {model.name}
            </Text>
            {model.recommended ? (
              <Chip box="bg-accent-soft">{t("localModels.recommended")}</Chip>
            ) : null}
          </View>
          {model.description ? (
            <Text size="footnote" tone="ink-2" accessibilityLanguage="en">
              {model.description}
            </Text>
          ) : null}
        </View>
        {can && downloaded && (offer.kind === "use" || offer.kind === "inUse") ? (
          <>
            <IconButton
              testID={`model-options-${model.id}`}
              icon={Ellipsis}
              label={t("localModels.options", { name: model.name })}
              disabled={busy}
              onPress={() => setMenu(true)}
            />
            <Menu open={menu} onClose={() => setMenu(false)} title={model.name} actions={options} />
          </>
        ) : null}
      </View>
      <View className="flex-row flex-wrap items-center gap-1.5">
        <Chip box={FIT_BOX[fit]} icon={fit === "fits" ? Check : undefined}>
          {t(`localModels.${fit}`)}
        </Chip>
        <Chip>{format.bytes(model.sizeBytes)}</Chip>
        {model.context ? <Chip>{t("localModels.context", { size: model.context })}</Chip> : null}
        {model.vision ? <Chip icon={Eye}>{t("localModels.vision")}</Chip> : null}
        {model.loaded ? <Chip>{t("localModels.inMemory")}</Chip> : null}
      </View>
      {fit === "tight" && offer.kind === "download" ? (
        <Aside>{t("localModels.tightNote")}</Aside>
      ) : null}
      {offer.kind === "tooBig" ? <Aside>{t("localModels.tooBigNote")}</Aside> : null}
      {offer.kind === "needsNewerEngine" ? <Aside>{t("localModels.needsEngine")}</Aside> : null}
      {offer.kind === "failed" && offer.job.error ? (
        <View className="flex-row items-start gap-1.5">
          <Icon icon={CircleAlert} size={14} tone="danger" />
          <Text size="footnote" className="flex-1">
            {t(`localModels.error.${offer.job.error}`)}
          </Text>
        </View>
      ) : null}
      {press ? (
        <View className="items-start">
          <Button
            testID={`model-${press.id}-${model.id}`}
            size="sm"
            variant="primary"
            accessibilityLabel={`${press.label} ${model.name}`}
            disabled={busy}
            onPress={press.run}
          >
            {press.label}
          </Button>
        </View>
      ) : offer.kind === "inUse" ? (
        <View className="flex-row items-center gap-1">
          <Icon icon={Check} size={14} tone="success" />
          <Text size="footnote" tone="ink-2" strong>
            {t("localModels.inUse")}
          </Text>
        </View>
      ) : offer.kind === "switching" ? (
        <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite">
          {t("localModels.switching")}
        </Text>
      ) : null}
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
    </View>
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
  const { fraction, paused, status, eta } = useJobWords(job);
  return (
    <View className="gap-2">
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t("localModels.progressLabel", { name })}
        accessibilityValue={{
          min: 0,
          max: 100,
          ...(fraction === null ? {} : { now: Math.round(fraction * 100) }),
          text: status,
        }}
        className="h-1.5 overflow-hidden rounded-full bg-fill-2"
      >
        <View
          className={`h-full rounded-full ${paused ? "bg-ink-3" : "bg-accent"}`}
          style={{ width: `${Math.max(3, (fraction ?? 0) * 100)}%` }}
        />
      </View>
      <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite" className="tabular-nums">
        {[status, eta].filter(Boolean).join(" · ")}
      </Text>
      {canChange && (paused || job.canPause || onCancel) ? (
        <View className="flex-row flex-wrap gap-2">
          {paused ? (
            <Button
              size="sm"
              variant="primary"
              disabled={busy || !job.canResume}
              onPress={onResume}
            >
              {t("localModels.resume")}
            </Button>
          ) : job.canPause ? (
            <Button size="sm" disabled={busy} onPress={onPause}>
              {t("localModels.pause")}
            </Button>
          ) : null}
          {onCancel ? (
            <Button size="sm" disabled={busy} onPress={onCancel}>
              {t("localModels.cancel")}
            </Button>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
