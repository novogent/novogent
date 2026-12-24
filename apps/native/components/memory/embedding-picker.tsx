import type { ModelChoice } from "@novogent/api/schemas/accounts";
import type { EmbeddingModel, EmbeddingModels } from "@novogent/api/schemas/memory";
import { searchEmbeddings, useEmbeddingFacts, useEmbeddingPick } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Select } from "@novogent/ui-native/components/select";
import { ListSkeleton } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { TextField } from "@/components/connections/fields";
import { ModelSearch } from "@/components/model/model-list";
import { go } from "@/lib/go";

/** A list longer than this gets a search field. */
const SEARCH_FROM = 8;

/**
 * Memory's search model: a connected service, then one of the embedding models it offers with its
 * price, the one Novogent suggests first, or a model typed by name. Picking one tries it at the
 * vector size memory uses before it is kept. It stands in a sheet.
 */
export function EmbeddingPicker({
  botId,
  current,
  onDone,
}: {
  botId: string;
  current: ModelChoice | null;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { services, loading, service, setService, problem, catalog, ...picks } = useEmbeddingPick(
    botId,
    current,
    onDone,
  );

  return (
    <View className="gap-5 px-5 pt-1">
      <View className="gap-2">
        <Select
          testID="embedding-service"
          label={t("memory.models.service")}
          options={services}
          value={service}
          placeholder={loading ? t("common.loading") : t("memory.models.pickService")}
          disabled={loading || picks.busy}
          onChange={setService}
        />
        <Text size="footnote" tone="ink-2" className="px-1">
          {t("memory.models.serviceHint")}
        </Text>
        <View className="items-start">
          <Button
            size="sm"
            onPress={() => {
              onDone();
              go("/settings/models");
            }}
          >
            {t("memory.models.addService")}
          </Button>
        </View>
      </View>

      {problem ? (
        <Text size="footnote" tone="danger" accessibilityRole="alert" className="px-1">
          {problem}
        </Text>
      ) : null}

      {service === null ? null : catalog.isPending ? (
        <ListSkeleton rows={4} />
      ) : (
        <Choices
          key={service}
          catalog={catalog.data ?? null}
          current={picks.current}
          saving={picks.saving}
          busy={picks.busy}
          onPick={picks.pick}
        />
      )}

      <Text size="footnote" tone="ink-2" className="px-1">
        {t("memory.models.embeddingNote")}
      </Text>
    </View>
  );
}

/** The service's models, the suggested one first and the rest from the cheapest; or a name to type. */
function Choices({
  catalog,
  current,
  saving,
  busy,
  onPick,
}: {
  /** Null when the service's list could not be read. */
  catalog: EmbeddingModels | null;
  current: string | null;
  saving: string | null;
  busy: boolean;
  onPick: (model: string) => void;
}) {
  const { t } = useTranslation();
  const facts = useEmbeddingFacts();
  const [query, setQuery] = useState("");
  const models = catalog?.models ?? [];
  const recommended = models.find((model) => model.id === catalog?.recommended) ?? null;
  const typedFirst = current !== null && !models.some((model) => model.id === current);
  const [typing, setTyping] = useState(typedFirst);
  const shown = searchEmbeddings(catalog, query);

  if (catalog && !catalog.embeds)
    return (
      <Text size="footnote" tone="ink-2" className="px-1">
        {t("memory.models.noEmbeddings")}
      </Text>
    );

  if (models.length === 0)
    return (
      <View className="gap-3">
        <Text size="footnote" tone="ink-2" className="px-1">
          {t(catalog ? "memory.models.noList" : "memory.models.listFailed")}
        </Text>
        <TypedModel initial={current ?? catalog?.recommended ?? ""} busy={busy} onSave={onPick} />
      </View>
    );

  const row = (model: EmbeddingModel) => (
    <Row
      key={model.id}
      testID={`embedding-${model.id}`}
      title={model.name}
      subtitle={facts(model) || undefined}
      detail={model.id === saving ? t("memory.models.saving") : undefined}
      chosen={model.id === current}
      disabled={busy}
      onPress={() => onPick(model.id)}
    />
  );

  return (
    <View className="gap-6">
      {models.length > SEARCH_FROM ? <ModelSearch value={query} onChange={setQuery} /> : null}

      {recommended && query.trim() === "" ? (
        <ListGroup title={t("memory.models.recommended")}>{row(recommended)}</ListGroup>
      ) : null}

      {shown.length > 0 ? (
        <ListGroup
          title={t("memory.models.all", { count: models.length })}
          footer={t("memory.models.sizeNote", { dimensions: catalog?.dimensions })}
        >
          {shown.map(row)}
        </ListGroup>
      ) : (
        <Text
          size="subhead"
          tone="ink-2"
          accessibilityLiveRegion="polite"
          className="py-6 text-center"
        >
          {t("models.noMatch", { query: query.trim() })}
        </Text>
      )}

      <View className="gap-3">
        <View className="items-start">
          <Button
            testID="embedding-type"
            variant="quiet"
            icon={typing ? ChevronUp : ChevronDown}
            accessibilityState={{ expanded: typing }}
            onPress={() => setTyping(!typing)}
          >
            {t("memory.models.typeOne")}
          </Button>
        </View>
        {typing ? (
          <TypedModel initial={typedFirst ? current : ""} busy={busy} onSave={onPick} />
        ) : null}
      </View>
    </View>
  );
}

/** A model named by hand, for a service whose list Novogent cannot read or a model it leaves out. */
function TypedModel({
  initial,
  busy,
  onSave,
}: {
  initial: string;
  busy: boolean;
  onSave: (model: string) => void;
}) {
  const { t } = useTranslation();
  const [model, setModel] = useState(initial);
  const ready = model.trim().length > 0 && !busy;
  return (
    <View className="gap-3">
      <TextField
        id="embedding-model"
        label={t("memory.models.model")}
        hint={t("memory.models.modelHint")}
        value={model}
        maxLength={256}
        onChange={setModel}
        autoComplete="off"
      />
      <Button
        testID="embedding-save"
        size="lg"
        disabled={!ready}
        busy={busy}
        onPress={() => onSave(model.trim())}
      >
        {busy ? t("memory.models.saving") : t("memory.models.save")}
      </Button>
    </View>
  );
}
