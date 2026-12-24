import type { ReadyViewEntry } from "@novogent/api/schemas/plans";
import type { ViewSummary } from "@novogent/api/schemas/views";
import { useDrawnReadyView, useDrawnView, useViewMaker, viewFields } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Card } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { Fact, FactPills, FactsCard } from "@/components/apps/facts";
import { OpenList } from "@/components/apps/open-list";
import { LiveFramePage, LiveFramePlaceholder } from "@/components/chat/live-frame";
import { useRosterWords } from "@/components/roster/words";

import { useBotNames } from "./rule-change";

const PREVIEW_HEIGHT = 240;

interface ListProps<T> {
  views: readonly T[];
  current: string | null;
  onOpen: (name: string) => void;
}

/** The registered views. */
export function ViewList({ views, current, onOpen }: ListProps<ViewSummary>) {
  const { t } = useTranslation();
  return (
    <OpenList
      label={t("views.title")}
      kind="view"
      rows={views.map(({ name, title, use }) => ({ name, title, about: use }))}
      current={current}
      onOpen={onOpen}
    />
  );
}

/** The ready-made views the company does not have yet. */
export function ReadyViewList({ views, current, onOpen }: ListProps<ReadyViewEntry>) {
  const { t } = useTranslation();
  return (
    <View testID="ready-views" className="gap-1.5">
      <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
        {t("views.ready.title")}
      </Text>
      <OpenList
        label={t("views.ready.title")}
        kind="ready"
        rows={views.map(({ id, title, promise }) => ({ name: id, title, about: promise }))}
        current={current}
        onOpen={onOpen}
      />
      <Text size="footnote" tone="ink-2" className="px-1">
        {t("views.ready.note")}
      </Text>
    </View>
  );
}

/** A view's page drawn with its sample data as a reply would draw it. */
function ViewSample({
  name,
  title,
  drawn,
  failed,
}: {
  name: string;
  title: string;
  drawn: { template: string; css: string; sample?: unknown } | undefined;
  failed: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Card>
      <View className="gap-3 px-4 py-3">
        <Text size="footnote" tone="ink-2" strong accessibilityRole="header">
          {t("views.sample")}
        </Text>
        {drawn ? (
          <LiveFramePage
            marker={{ "data-view": name }}
            page={drawn.template}
            css={drawn.css}
            title={title}
            caption={title}
            data={drawn.sample}
            start={PREVIEW_HEIGHT}
            onSend={null}
          />
        ) : failed ? (
          <Text size="footnote" tone="ink-2">
            {t("chat.view.unread")}
          </Text>
        ) : (
          <LiveFramePlaceholder
            label={t("chat.view.opening", { name: title })}
            height={PREVIEW_HEIGHT}
          />
        )}
      </View>
    </Card>
  );
}

/** What a Bot writes to draw a view and the data it reads, with a line under them. */
function ViewFacts({
  name,
  schema,
  footer,
}: {
  name: string;
  schema: Record<string, unknown> | undefined;
  footer?: string;
}) {
  const { t } = useTranslation();
  const fields = viewFields(schema);
  return (
    <FactsCard footer={footer}>
      <Fact label={t("views.name")} value={name} selectable />
      {fields.length > 0 ? (
        <Fact label={t("views.fields")}>
          <FactPills items={fields} empty="" />
        </Fact>
      ) : null}
    </FactsCard>
  );
}

/**
 * One view open: its page drawn with its sample data as a reply would draw it, then what a Bot
 * writes to draw it, the data it reads, and who registered it when.
 */
export function ViewDetail({ view }: { view: ViewSummary }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const maker = useViewMaker(useBotNames());
  const page = useDrawnView(view.version);
  const by = t("views.by", { name: maker(view.by) });
  const changed = t("views.changed", { when: words.time(view.at, Date.now()) });
  return (
    <View className="gap-4">
      <ViewSample name={view.name} title={view.title} {...page} />
      <ViewFacts name={view.name} schema={view.schema} footer={`${by} · ${changed}`} />
    </View>
  );
}

/** A ready-made view open, drawn with its sample before anyone adds it. */
export function ReadyViewDetail({ view }: { view: ReadyViewEntry }) {
  const page = useDrawnReadyView(view.id);
  return (
    <View className="gap-4">
      <ViewSample name={view.id} title={view.title} {...page} />
      <ViewFacts name={view.id} schema={page.drawn?.schema} />
    </View>
  );
}
