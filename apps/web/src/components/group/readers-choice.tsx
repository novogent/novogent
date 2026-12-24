import type { Participant } from "@novogent/api/schemas/participant";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ChevronRight, Lock } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useBotRights } from "@/components/bot-page/rights";
import { Sheet } from "@/components/bot-page/sheet";
import { useChatPlace } from "@/components/chat/pane";
import { Notice } from "@/components/states";
import { useRefreshTopics } from "@novogent/core/queries";
import { useTopic } from "@/components/topics/use-topics";
import { client, orpc } from "@/utils/orpc";

import { PeoplePicker } from "./people-picker";

/** Who a conversation with one Bot is for. */
export type Readers = "me" | "people" | "everyone";

/** Toggles one id in a set of picked people. */
export function toggled(prior: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(prior);
  if (!next.delete(id)) next.add(id);
  return next;
}

/** Who reads a new conversation with one Bot: a choice, and below it the people or what it means. */
export function ReadersChoice({
  choices,
  value,
  onChange,
  surface,
  people,
  failed,
  onRetry,
  picked,
  onToggle,
  disabled,
}: {
  choices: readonly Readers[];
  value: Readers;
  onChange: (value: Readers) => void;
  surface: "card" | "ground";
  people: readonly Participant[] | undefined;
  failed: boolean;
  onRetry: () => void;
  picked: ReadonlySet<string>;
  onToggle: (id: string) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  return (
    <fieldset disabled={disabled} data-readers={value} className="flex min-w-0 flex-col gap-3">
      {/* In a sheet its title asks this already. */}
      {surface === "ground" ? (
        <p aria-hidden className="-mb-1 px-4 text-footnote font-semibold text-ink-2">
          {t("groups.readers.legend")}
        </p>
      ) : null}
      <Segmented<Readers>
        legend={t("groups.readers.legend")}
        value={value}
        onChange={onChange}
        surface={surface}
        options={choices.map((choice) => ({
          value: choice,
          label: t(`groups.readers.short.${choice}`),
          name: t(`groups.readers.name.${choice}`),
        }))}
      />
      {value === "people" ? (
        <PeoplePicker
          people={people}
          failed={failed}
          onRetry={onRetry}
          picked={picked}
          onToggle={onToggle}
          disabled={disabled}
        />
      ) : (
        <p className="px-4 text-footnote text-pretty text-ink-2">
          {t(`groups.readers.note.${value}`)}
        </p>
      )}
    </fieldset>
  );
}

/**
 * Over the composer of a person's own topic nothing was said in yet: that they alone read it, and
 * the choice of other readers. Those get a new topic, because a person's own one is never opened to
 * others; the empty one goes unless `keep` says something is written in it.
 */
export function OwnTopicReaders({
  botId,
  topic,
  keep,
}: {
  botId: string;
  topic: string;
  keep: boolean;
}) {
  const { t } = useTranslation();
  const { may } = useBotRights(botId);
  const own = useTopic(botId, topic);
  const [open, setOpen] = useState(false);
  const people = useQuery({
    ...orpc.shared.people.queryOptions({ input: { botIds: [botId] } }),
    enabled: may("share"),
    meta: { ownErrorState: true },
  });
  if (!own || own.audience || !may("share") || !people.data?.length) return null;
  return (
    <>
      <button
        type="button"
        data-own-topic
        onClick={() => setOpen(true)}
        className="pressable flex min-h-8 max-w-full items-center gap-2 self-start rounded-full ps-2 pe-2.5 text-caption text-ink-2 hover:bg-fill-1 pointer-coarse:min-h-11"
      >
        <Lock aria-hidden className="size-3.5 flex-none" />
        <span className="truncate">{t("groups.readers.onlyYou")}</span>
        <ChevronRight aria-hidden className="size-3.5 flex-none" />
      </button>
      <Sheet open={open} onOpenChange={setOpen} title={t("groups.readers.title")}>
        <ReadersForm
          botId={botId}
          topic={topic}
          title={own.title}
          keep={keep}
          people={people.data}
          onClose={() => setOpen(false)}
        />
      </Sheet>
    </>
  );
}

function ReadersForm({
  botId,
  topic,
  title,
  keep,
  people,
  onClose,
}: {
  botId: string;
  topic: string;
  title: string | null;
  keep: boolean;
  people: readonly Participant[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const place = useChatPlace();
  const refresh = useRefreshTopics();
  const [readers, setReaders] = useState<Readers>("me");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<"person" | "failed" | null>(null);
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
      await navigate({ ...place({ botId, topic: made.id }), replace: true });
      if (!keep) {
        // Left first, so the screen never shows a chat that is gone.
        await client.topics.remove({ botId, topic }).catch(() => undefined);
        // Two chats of a Bot cannot share a title, so the new one takes it from the empty one.
        if (title)
          await client.topics
            .rename({ botId, topic: made.id, title })
            .catch(() => toast.error(t("topics.failed")));
      }
      void refresh(botId);
    } catch (error) {
      setFailure(
        error instanceof ORPCError && error.code === "PERSON_NOT_ALLOWED" ? "person" : "failed",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <ReadersChoice
        choices={["me", "people", "everyone"]}
        value={readers}
        onChange={setReaders}
        surface="card"
        people={people}
        failed={false}
        onRetry={() => undefined}
        picked={picked}
        onToggle={(id) => setPicked((prior) => toggled(prior, id))}
        disabled={busy}
      />
      {failure ? (
        <Notice tone="danger">
          {t(failure === "person" ? "groups.people.notAllowed" : "topics.failed")}
        </Notice>
      ) : null}
      <Button
        variant="primary"
        size="lg"
        data-action="set-readers"
        disabled={readers === "people" && joining.length === 0}
        busy={busy}
        onClick={() => void start()}
      >
        {t(readers === "me" ? "groups.readers.keep" : "groups.createShared")}
      </Button>
    </div>
  );
}
