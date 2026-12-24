import type {
  ModelInfo,
  ModelOptions,
  ModelPick,
  ModelWarning,
} from "@novogent/api/schemas/models";
import {
  arrangeModels,
  MODEL_SEARCH_FROM,
  modelCount,
  pinKey,
  prettyModel,
  samePick,
} from "@novogent/core";
import { useApi, useBackAt, useModelPrice, usePinModel } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { EmptyState } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { Pin, PinOff } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { useBotModelSearch } from "@/components/settings/model-home";
import { go } from "@/lib/go";

export { usePriceFormat } from "@novogent/core/queries";

/** A choice above every model, such as Automatic or "Same as Ada". */
export interface LeadChoice {
  label: string;
  hint?: string;
  selected: boolean;
  busy: boolean;
  onPick: () => void;
}

/** Hermes asked before a model, for these reasons; nothing changed until the person agrees. */
export function ModelWarnings({
  model,
  warnings,
  busy,
  onConfirm,
}: {
  model: string;
  warnings: readonly ModelWarning[];
  busy: boolean;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  const name = { model: prettyModel(model) };
  return (
    <View accessibilityLiveRegion="assertive" className="gap-3 rounded-xl bg-warning-soft p-4">
      {warnings.map((warning, index) =>
        warning.kind === "other" ? (
          <View key={index} className="gap-1">
            <Text size="subhead">{t("models.warned")}</Text>
            {/* Hermes's own text, which it writes in English only. */}
            <Text size="footnote" accessibilityLanguage="en">
              {warning.message}
            </Text>
          </View>
        ) : (
          <Text key={index} size="subhead">
            {warning.kind === "cost" ? t("models.costly", name) : t("models.trains")}
          </Text>
        ),
      )}
      <Button testID="model-confirm" variant="primary" busy={busy} onPress={onConfirm}>
        {t("models.costlyConfirm", name)}
      </Button>
    </View>
  );
}

/** The search field above a long model list. */
export function ModelSearch({
  value,
  onChange,
}: {
  value: string;
  onChange: (query: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <SearchField
      testID="model-search"
      label={t("models.search")}
      placeholder={t("models.search")}
      value={value}
      onChange={onChange}
    />
  );
}

/**
 * The connected services' models to pick one from: pinned models first, then each service, with the
 * shortlist Hermes features for a service of many makers' models; each model with its price and any
 * limit it rests at. Pins belong to the installation and change here for every list.
 */
export function ModelList({
  botId,
  options,
  current,
  saving,
  onPick,
  onLeave,
  lead,
  exclude,
  initialQuery = "",
}: {
  /** The Bot whose model options these are, so a pin updates its cached list. */
  botId: string;
  options: Pick<ModelOptions, "groups" | "pins">;
  current: ModelPick | null;
  /** The model being saved (`pinKey`), "lead" for the lead choice, or null. */
  saving: string | null;
  onPick: (pick: ModelPick) => void;
  /** Closes the sheet the list stands in, before a page opens. */
  onLeave?: () => void;
  lead?: LeadChoice;
  exclude?: readonly ModelPick[];
  initialQuery?: string;
}) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const settings = useBotModelSearch(botId);
  const describe = useModelPrice();
  const pin = usePinModel(botId, options.pins);
  const backAt = useBackAt();
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });

  const owner = access.data?.superadmin === true && settings !== null;
  const toSettings = (service?: string) => {
    const search = new URLSearchParams({ ...settings, ...(service ? { service } : {}) }).toString();
    onLeave?.();
    go(search ? `/settings/models?${search}` : "/settings/models");
  };
  const count = modelCount(options.groups);
  if (count === 0)
    return (
      <EmptyState
        title={t("models.none")}
        body={t(owner ? "models.nonePointer" : "models.noneMember")}
        action={
          owner ? <Button onPress={() => toSettings()}>{t("models.connect")}</Button> : undefined
        }
      />
    );

  const list = arrangeModels(options.groups, options.pins, { query, open, keep: current, exclude });
  const busy = saving !== null;
  // A service whose sign-in expired lists only the Bot's own model, which nothing can switch to.
  const expired = new Set(options.groups.filter((g) => g.signInExpired).map((g) => g.service));
  const priced = [...list.pinned, ...list.groups.flatMap((g) => g.models)].some(
    (m) => m.price !== null && (m.price.input > 0 || m.price.output > 0),
  );

  const row = (model: ModelInfo, service: string, serviceName?: string) => {
    const pick = { service, model: model.id };
    const key = pinKey(pick);
    const pinned = options.pins.includes(key);
    const name = prettyModel(model.id);
    const facts = [
      serviceName,
      model.price ? describe(model.price) : null,
      model.restingUntil ? t("accounts.plan.resting", { time: backAt(model.restingUntil) }) : null,
    ].filter(Boolean);
    return (
      <View key={key} className="flex-row items-center">
        <View className="flex-1">
          <Row
            testID={`model-${key}`}
            title={name}
            subtitle={facts.join(" · ") || undefined}
            subtitleTone={model.restingUntil ? "warning" : "ink-2"}
            chosen={samePick(current, pick)}
            trailing={saving === key ? <ActivityIndicator size="small" /> : undefined}
            disabled={busy || expired.has(service)}
            onPress={() => onPick(pick)}
          />
        </View>
        <IconButton
          icon={pinned ? PinOff : Pin}
          label={t(pinned ? "models.unpin" : "models.pin", { model: name })}
          onPress={() => void pin(pick, !pinned)}
        />
      </View>
    );
  };

  return (
    <View className="gap-6">
      {count > MODEL_SEARCH_FROM || initialQuery ? (
        <ModelSearch value={query} onChange={setQuery} />
      ) : null}
      {lead && query.trim() === "" ? (
        <ListGroup>
          <Row
            testID="model-lead"
            title={lead.label}
            subtitle={lead.hint}
            chosen={lead.selected}
            trailing={lead.busy ? <ActivityIndicator size="small" /> : undefined}
            disabled={busy}
            onPress={lead.onPick}
          />
        </ListGroup>
      ) : null}
      {list.pinned.length === 0 && list.groups.length === 0 ? (
        <Text
          size="subhead"
          tone="ink-2"
          accessibilityLiveRegion="polite"
          className="py-6 text-center"
        >
          {t("models.noMatch", { query: query.trim() })}
        </Text>
      ) : null}
      {list.pinned.length > 0 ? (
        <ListGroup title={t("models.pinned")}>
          {list.pinned.map((model) =>
            row(model, model.service, list.mixed ? model.serviceName : undefined),
          )}
        </ListGroup>
      ) : null}
      {list.groups.map((group) => {
        const opened = open.has(group.service);
        const aside = group.signInExpired
          ? t("accounts.expired.rowAnonymous")
          : group.restingUntil
            ? t("accounts.plan.resting", { time: backAt(group.restingUntil) })
            : undefined;
        return (
          <ListGroup key={group.service} title={group.name} aside={aside}>
            {group.models.map((model) => row(model, group.service))}
            {group.signInExpired && owner ? (
              <Row
                title={t("accounts.expired.action")}
                opens
                onPress={() => toSettings(group.service)}
              />
            ) : null}
            {group.hidden > 0 || (opened && query.trim() === "") ? (
              <Row
                title={
                  opened ? t("models.showFewer") : t("models.showMore", { count: group.hidden })
                }
                onPress={() =>
                  setOpen((was) => {
                    const next = new Set(was);
                    if (opened) next.delete(group.service);
                    else next.add(group.service);
                    return next;
                  })
                }
              />
            ) : null}
          </ListGroup>
        );
      })}
      {priced ? (
        <Text size="footnote" tone="ink-2" className="px-1">
          {t("models.priceNote")}
        </Text>
      ) : null}
    </View>
  );
}
