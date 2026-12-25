import { STYLE_MAX } from "@novogent/api/schemas/writing-style";
import { useReadyJobs, useStartedTopic, useWritingStyle } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Textarea } from "@novogent/ui/components/field";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { BotPick, useBotPick } from "@/components/routines/job-sheet";
import { ListSkeleton, LoadError } from "@/components/states";
import { useSentFrom } from "@/lib/sent-from";

import { ButtonRow, ListGroup } from "./list";

/** The person's page about how they write their mail, which only they read, change and delete. */
export function WritingStyleRow() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <ListGroup>
        <ButtonRow
          id="settings-writing"
          title={t("readyJobs.style.title")}
          subtitle={t("readyJobs.style.row")}
          wrap
          chevron
          onClick={() => setOpen(true)}
        />
      </ListGroup>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={t("readyJobs.style.title")}
        description={t("readyJobs.style.intro")}
      >
        <WritingStyle />
      </Sheet>
    </>
  );
}

function WritingStyle() {
  const { t } = useTranslation();
  const page = useWritingStyle();
  if (page.pending) return <ListSkeleton label={t("common.loading")} rows={2} />;
  if (page.failed)
    return <LoadError message={t("readyJobs.style.loadError")} onRetry={page.retry} />;
  const { style } = page;
  return style ? (
    // Keyed, so lines a Bot wrote meanwhile replace the ones shown.
    <StylePage key={style.updatedAt} lines={style.lines} page={page} />
  ) : (
    <AllowStyle page={page} />
  );
}

function StylePage({ lines, page }: { lines: string; page: ReturnType<typeof useWritingStyle> }) {
  const { t } = useTranslation();
  const [text, setText] = useState(lines);
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        page.save(text);
      }}
    >
      <Field
        label={t("readyJobs.style.label")}
        hint={lines ? undefined : t("readyJobs.style.waiting")}
      >
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            aria-describedby={describedBy}
            name="writing-style"
            rows={6}
            maxLength={STYLE_MAX}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-wrap justify-between gap-2">
        <Button
          variant="quietDanger"
          data-action="remove-style"
          busy={page.removing}
          onClick={() => page.remove()}
        >
          {t("readyJobs.style.remove")}
        </Button>
        <Button
          type="submit"
          variant="primary"
          busy={page.saving}
          disabled={text.trim() === lines.trim()}
        >
          {t("readyJobs.style.save")}
        </Button>
      </div>
    </form>
  );
}

/** The question before a Bot reads any sent mail for this, and which Bot does it. */
function AllowStyle({ page }: { page: ReturnType<typeof useWritingStyle> }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { jobs, pending } = useReadyJobs();
  const mail = jobs.find(({ key }) => key === "mail-answers")?.state;
  const bots = mail?.state === "ready" ? mail.bots : [];
  const { botId, pick } = useBotPick(bots);
  const chat = useStartedTopic({
    mark: useSentFrom(),
    open: ({ botId: at, topic }) =>
      void navigate({ to: "/bots/$botId", params: { botId: at }, search: { topic } }),
  });
  return (
    <div className="space-y-4">
      <p className="text-subhead text-pretty">{t("readyJobs.style.none")}</p>
      <BotPick label={t("readyJobs.style.who")} bots={bots} value={botId} onChange={pick} />
      {!pending && bots.length === 0 ? (
        <p className="text-footnote text-ink-2">{t("readyJobs.style.noMail")}</p>
      ) : null}
      <Button
        variant="primary"
        data-action="allow-style"
        busy={page.allowing || chat.busy}
        disabled={!botId}
        onClick={() => page.allow(() => chat.send({ botId, text: t("readyJobs.style.learn") }))}
      >
        {t("readyJobs.style.allow")}
      </Button>
    </div>
  );
}
