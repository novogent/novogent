import type { Participant } from "@novogent/api/schemas/participant";
import { useChooseReaders, useSharePeople, useTopic, type Readers } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { useNavigate } from "@tanstack/react-router";
import { ChevronRight, Lock } from "lucide-react";
import { useState } from "react";

import { useBotRights } from "@/components/bot-page/rights";
import { Sheet } from "@/components/bot-page/sheet";
import { useChatPlace } from "@/components/chat/pane";
import { Notice } from "@/components/states";

import { PeoplePicker } from "./people-picker";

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
  const people = useSharePeople(botId, may("share"));
  if (!own || own.audience || !people.length) return null;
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
          people={people}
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
  const form = useChooseReaders({
    botId,
    topic,
    title,
    keep,
    people,
    open: (made) => navigate({ ...place({ botId, topic: made }), replace: true }),
    onClose,
  });

  return (
    <div className="flex flex-col gap-5">
      <ReadersChoice
        choices={["me", "people", "everyone"]}
        value={form.readers}
        onChange={form.setReaders}
        surface="card"
        people={people}
        failed={false}
        onRetry={() => undefined}
        picked={form.picked}
        onToggle={form.toggle}
        disabled={form.busy}
      />
      {form.failure ? <Notice tone="danger">{form.failure}</Notice> : null}
      <Button
        variant="primary"
        size="lg"
        data-action="set-readers"
        disabled={!form.ready}
        busy={form.busy}
        onClick={() => void form.start()}
      >
        {t(form.readers === "me" ? "groups.readers.keep" : "groups.createShared")}
      </Button>
    </div>
  );
}
