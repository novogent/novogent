import { personId } from "@novogent/api/schemas/person";
import { messageClock } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { BotFace } from "@/components/bot-face";
import { PersonMark } from "@/components/person-mark";
import { authClient } from "@/lib/auth-client";
import { orpc } from "@/utils/orpc";

/**
 * What opens a run of a Bot's replies in a chat or a group: its 24 px face, its name, then the
 * clock the run began (`at`), or "Working" in the shimmer while a reply of the run is still being
 * written. The heading holds the name alone, so the clock does not change how it is announced.
 */
export function BotSpeaker({
  botId,
  hue,
  name,
  live,
  at,
}: {
  botId: string;
  hue: number;
  name: string;
  live: boolean;
  at: number | null;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div className="flex min-w-0 items-center gap-2">
      <h2 className="flex min-w-0 items-center gap-2">
        <BotFace botId={botId} hue={hue} size={24} state={live ? "working" : "idle"} />
        <span className="min-w-0 truncate font-heading text-subhead font-medium text-ink">
          {name}
        </span>
      </h2>
      {live ? (
        <span data-speaker-state className="shrink-0 text-caption text-shimmer">
          {t("botState.working")}
        </span>
      ) : at !== null ? (
        <time
          data-speaker-time
          dateTime={new Date(at).toISOString()}
          className="shrink-0 text-caption text-ink-3 tabular-nums"
        >
          {messageClock(at, i18n.language)}
        </time>
      ) : null}
    </div>
  );
}

/**
 * What opens a run of a person's messages, at the bubble's side: their name, then their picture or
 * initial at 24 px. `data-writer` holds the name, for the reader's own messages too.
 */
export function PersonSpeaker({ name, picture }: { name: string; picture: string | null }) {
  return (
    <p className="flex max-w-full min-w-0 items-center gap-2">
      <span data-writer className="min-w-0 truncate font-heading text-subhead font-medium text-ink">
        {name}
      </span>
      <PersonMark
        name={name}
        picture={picture}
        className="size-6 bg-fill-3 text-caption text-ink"
      />
    </p>
  );
}

/** The reader as a chat shows them: their name and their picture, from the session. */
export function useReaderMark(): { id: string | null; name: string; picture: string | null } {
  const user = authClient.useSession().data?.user;
  return {
    id: user?.id ?? null,
    name: user?.name || user?.email || "",
    picture: user?.image ?? null,
  };
}

/**
 * The pictures of the company's people by the id a chat names them with (`person:<user id>`).
 * The organization chart is read only while `needed`, when the chat shows another person's message.
 */
export function usePeoplePictures(needed: boolean): ReadonlyMap<string, string> {
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    enabled: needed,
    staleTime: 5 * 60_000,
    retry: false,
    meta: { ownErrorState: true },
  });
  return useMemo(
    () =>
      new Map(
        (chart.data?.members ?? []).flatMap((member) =>
          member.kind === "person" && member.picture
            ? [[personId(member.ref), member.picture] as const]
            : [],
        ),
      ),
    [chart.data],
  );
}
