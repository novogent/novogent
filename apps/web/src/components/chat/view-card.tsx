import { viewDataProblem } from "@novogent/api/schemas/views";
import { viewVersionAt, type ViewUse } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useMemo } from "react";

import { orpc } from "@/utils/orpc";

import { LiveFramePage, LiveFramePlaceholder } from "./live-frame";
import { usePreviewChat } from "./preview-card";

/**
 * When the reply around a view was written, so it draws with the version of its time; null for the
 * reply being written, which draws with the newest. The device's own clock never picks a version.
 */
const ViewMoment = createContext<number | null>(null);
export const ViewMomentProvider = ViewMoment.Provider;

const START_HEIGHT = 240;

/**
 * A reply's ```view fence: its data drawn by the registered view of that name, as the view stood
 * when the reply was written. A fence that could not be read, a view not registered then or data
 * that misses its schema shows an empty card; the Bot hears why before its next turn.
 */
export function ViewBlock({ view }: { view: ViewUse }) {
  const { t } = useTranslation();
  const at = useContext(ViewMoment);
  const chat = usePreviewChat();
  const readable = view.problem === null;
  const history = useQuery({
    ...orpc.views.history.queryOptions({ input: { name: view.name } }),
    enabled: readable,
    meta: { ownErrorState: true },
  });
  const id = history.data ? viewVersionAt(history.data, at ?? Number.POSITIVE_INFINITY) : null;
  const version = useQuery({
    ...orpc.views.drawn.queryOptions({ input: { id: id ?? "" } }),
    enabled: id !== null,
    meta: { ownErrorState: true },
    staleTime: Number.POSITIVE_INFINITY,
  });
  const problem = useMemo(
    () => (version.data ? viewDataProblem(version.data.schema, view.data) : null),
    [version.data, view.data],
  );

  if (!readable || (history.data && id === null) || problem !== null)
    return <EmptyView label={version.data?.title ?? view.name} text={t("chat.view.unreadable")} />;
  if (history.isError || version.isError)
    return <EmptyView label={view.name} text={t("chat.view.unread")} />;
  if (!version.data)
    return (
      <LiveFramePlaceholder
        label={t("chat.view.opening", { name: view.name })}
        height={START_HEIGHT}
      />
    );
  return (
    <LiveFramePage
      marker={{ "data-view": view.name }}
      page={version.data.template}
      css={version.data.css}
      title={version.data.title}
      caption={version.data.title}
      data={view.data}
      start={START_HEIGHT}
      onSend={chat?.onSend ?? null}
      drawn={
        chat?.reports
          ? { botId: chat.botId, page: { kind: "view", version: version.data.id } }
          : null
      }
    />
  );
}

function EmptyView({ label, text }: { label: string; text: string }) {
  return (
    <figure
      data-view-unread
      className="m-0 flex min-h-24 min-w-0 flex-col justify-center gap-0.5 rounded-3xl border border-dashed border-line-strong p-4"
    >
      <figcaption className="truncate text-footnote font-medium text-ink-2">{label}</figcaption>
      <span className="text-footnote text-ink-3">{text}</span>
    </figure>
  );
}
