import type { Participant } from "@novogent/api/schemas/participant";
import type { Audience } from "@novogent/api/schemas/shared";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { shownNames } from "../groups/lines.ts";
import { dateFormat } from "../reader-clock.ts";
import { useApi } from "./api.ts";
import { useRefreshTopics } from "./topics.ts";

/** Who a conversation with one Bot is for. */
export type Readers = "me" | "people" | "everyone";

/** Toggles one id in a set of picked people. */
export function toggled(prior: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(prior);
  if (!next.delete(id)) next.add(id);
  return next;
}

const notAllowed = (error: unknown) =>
  error instanceof ORPCError && error.code === "PERSON_NOT_ALLOWED";

/** The line that says who reads a conversation, `me` last as "you". */
export function useReadBy(audience: Audience, me: string | undefined): string {
  const { t, i18n } = useTranslation();
  return useMemo(() => {
    const others = audience.people.flatMap(({ id, name }) => (id === me ? [] : [name]));
    const { names, more } = shownNames(others);
    const readers = new Intl.ListFormat(i18n.language, {
      style: "long",
      type: "conjunction",
    }).format([
      ...names,
      ...(more > 0 ? [t("groups.people.more", { count: more })] : []),
      t("groups.people.me"),
    ]);
    return t(audience.everyone ? "groups.people.readByEveryone" : "groups.people.readBy", {
      names: readers,
    });
  }, [audience, me, i18n.language, t]);
}

/** How a reader came in: the host, who added them and when, or null for one there from the start. */
export function useJoinedWords(audience: Audience) {
  const { t, i18n } = useTranslation();
  const day = dateFormat(i18n.language, { dateStyle: "medium" });
  return ({ id, joined }: Audience["people"][number]): string | null => {
    if (id === audience.host) return t("groups.people.host");
    if (!joined) return null;
    const date = day.format(joined.at);
    return joined.by === null
      ? t("groups.people.joined", { date })
      : t("groups.people.addedBy", { name: joined.by, date });
  };
}

/** Somebody about to be taken out of a conversation, or the reader about to leave it. */
export type Leaving = { id: string; name: string; me: boolean };

/**
 * Takes somebody out of a conversation: a group, or a topic, by its `id`. `onLeft` runs once the
 * reader left it, `onChanged` once somebody else is out.
 */
export function useLeaving({
  id,
  onLeft,
  onChanged,
}: {
  id: string;
  onLeft: () => void;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const queryClient = useQueryClient();
  const [asked, setAsked] = useState<Leaving | null>(null);
  const [busy, setBusy] = useState(false);
  const end = async ({ id: userId, name, me }: Leaving) => {
    setBusy(true);
    try {
      await client.shared.remove({ id, userId });
      setAsked(null);
      tell({ text: me ? t("groups.people.left") : t("groups.people.removed", { name }) });
      if (me) onLeft();
      else onChanged();
      void queryClient.invalidateQueries();
    } catch {
      tell({ tone: "error", text: t("groups.people.failed") });
    } finally {
      setBusy(false);
    }
  };
  return { asked, setAsked, busy, end };
}

/** The people a conversation's host may add, those picked, and adding them. */
export function useAddPeople(id: string, onAdded: () => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const addable = useQuery({
    ...orpc.shared.addable.queryOptions({ input: { id } }),
    meta: { ownErrorState: true },
  });
  const joining = (addable.data ?? []).filter((person) => picked.has(person.id));
  const add = async () => {
    setBusy(true);
    try {
      await client.shared.add({ id, people: joining.map((person) => person.id) });
      tell({ text: t("groups.people.added", { count: joining.length }) });
      onAdded();
    } catch (error) {
      void addable.refetch();
      tell({
        tone: "error",
        text: t(notAllowed(error) ? "groups.people.notAllowed" : "groups.people.failed"),
      });
    } finally {
      setBusy(false);
    }
  };
  return {
    addable,
    picked,
    toggle: (person: string) => setPicked((prior) => toggled(prior, person)),
    count: joining.length,
    busy,
    add,
  };
}

/** The people a Bot's conversation could be opened to; none while the person may not share it. */
export function useSharePeople(botId: string, allowed: boolean): readonly Participant[] {
  const { orpc } = useApi();
  const people = useQuery({
    ...orpc.shared.people.queryOptions({ input: { botIds: [botId] } }),
    enabled: allowed,
    meta: { ownErrorState: true },
  });
  return (allowed && people.data) || NOBODY;
}

const NOBODY: readonly Participant[] = [];

/**
 * Gives a topic nothing was said in yet other readers. Those get a new topic, because a person's own
 * one is never opened to others; the empty one goes unless `keep` says something is written in it.
 * `open` shows the new topic in the place of the old one.
 */
export function useChooseReaders({
  botId,
  topic,
  title,
  keep,
  people,
  open,
  onClose,
}: {
  botId: string;
  topic: string;
  title: string | null;
  keep: boolean;
  people: readonly Participant[];
  open: (topic: string) => unknown;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const refresh = useRefreshTopics();
  const [readers, setReaders] = useState<Readers>("me");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const joining = people.flatMap(({ id }) => (picked.has(id) ? [id] : []));

  const start = async () => {
    if (readers === "me") return onClose();
    setBusy(true);
    setFailure(null);
    try {
      const made = await client.topics.create({
        botId,
        ...(readers === "everyone" ? { everyone: true } : { people: joining }),
      });
      onClose();
      await open(made.id);
      if (!keep) {
        // Left first, so the screen never shows a chat that is gone.
        await client.topics.remove({ botId, topic }).catch(() => undefined);
        // Two chats of a Bot cannot share a title, so the new one takes it from the empty one.
        if (title)
          await client.topics
            .rename({ botId, topic: made.id, title })
            .catch(() => tell({ tone: "error", text: t("topics.failed") }));
      }
      void refresh(botId);
    } catch (error) {
      setFailure(t(notAllowed(error) ? "groups.people.notAllowed" : "topics.failed"));
    } finally {
      setBusy(false);
    }
  };

  return {
    readers,
    setReaders,
    picked,
    toggle: (id: string) => setPicked((prior) => toggled(prior, id)),
    busy,
    failure,
    /** Whether a choice stands that can be carried out. */
    ready: readers !== "people" || joining.length > 0,
    start,
  };
}
