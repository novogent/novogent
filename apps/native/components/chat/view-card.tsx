import type { ViewUse } from "@novogent/core";
import { useReplyView } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { LiveFramePage, LiveFramePlaceholder } from "./live-frame";
import { usePreviewChat } from "./preview-card";

export { ViewMomentProvider } from "@novogent/core/queries";

const START_HEIGHT = 240;

/**
 * A reply's ```view fence: its data drawn by the registered view of that name, as the view stood
 * when the reply was written. A fence that could not be read, a view not registered then or data
 * that misses its schema shows an empty card; the Bot hears why before its next turn.
 */
export function ViewBlock({ view }: { view: ViewUse }) {
  const { t } = useTranslation();
  const chat = usePreviewChat();
  const drawing = useReplyView(view);
  if (drawing.state === "unreadable")
    return <EmptyView label={drawing.label} text={t("chat.view.unreadable")} />;
  if (drawing.state === "unread")
    return <EmptyView label={view.name} text={t("chat.view.unread")} />;
  if (drawing.state === "opening")
    return (
      <LiveFramePlaceholder
        label={t("chat.view.opening", { name: view.name })}
        height={START_HEIGHT}
      />
    );
  const { version } = drawing;
  return (
    <LiveFramePage
      marker={{ "data-view": view.name }}
      page={version.template}
      css={version.css}
      title={version.title}
      caption={version.title}
      data={view.data}
      start={START_HEIGHT}
      onSend={chat?.onSend ?? null}
      drawn={
        chat?.reports ? { botId: chat.botId, page: { kind: "view", version: version.id } } : null
      }
    />
  );
}

function EmptyView({ label, text }: { label: string; text: string }) {
  return (
    <View
      testID="view-unread"
      accessible
      className="min-h-24 justify-center gap-0.5 rounded-3xl border border-dashed border-line-strong p-4"
    >
      <Text size="footnote" tone="ink-2" strong>
        {label}
      </Text>
      <Text size="footnote" tone="ink-2">
        {text}
      </Text>
    </View>
  );
}
