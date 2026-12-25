import type { Meeting } from "@novogent/api/schemas/meetings";
import { useMeetingActions, useMeetingCard, useMeetingWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { Video, X } from "lucide-react";

/**
 * One call as its card shows it: where it stands, what the person can do about it, and "Leave now"
 * while it runs. Over the message box (`inChat`) it also opens the notes and closes once it ended.
 */
export function CallCard({
  meeting,
  now,
  name,
  inChat = false,
}: {
  meeting: Meeting;
  /** When it was read, which its minutes count to. */
  now: number;
  name: string;
  inChat?: boolean;
}) {
  const { t } = useTranslation();
  const words = useMeetingWords(name);
  const { leave, close } = useMeetingActions(name);
  const ended = meeting.state === "ended";
  const written = meeting.notes === "done";
  const more = ended ? (written ? null : words.reason(meeting)) : words.hint(meeting);
  return (
    <section
      aria-label={t("meetings.title")}
      data-meeting={meeting.state}
      className={cn(
        "flex items-center gap-3 py-2.5 ps-3.5 pe-2",
        inChat ? "rounded-2xl bg-elevated" : "card",
      )}
    >
      <Video aria-hidden className="size-4.5 shrink-0 self-start text-ink-2" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-subhead">{words.title(meeting)}</p>
        <p role="status" className="text-footnote text-pretty text-ink-2">
          {words.stage(meeting, now)}
        </p>
        {more ? <p className="text-footnote text-pretty text-ink-2">{more}</p> : null}
      </div>
      {ended ? null : (
        <Button
          size="sm"
          data-action="leave-call"
          busy={leave.isPending}
          onClick={() => leave.mutate(meeting.id)}
        >
          {t("meetings.leave")}
        </Button>
      )}
      {inChat && ended ? (
        <>
          {written || meeting.notes === "failed" ? (
            <Link
              to="/bots/$botId/meetings/$meetingId"
              params={{ botId: meeting.botId, meetingId: meeting.id }}
              data-action="open-notes"
              className={buttonVariants({ size: "sm" })}
            >
              {t("meetings.open")}
            </Link>
          ) : null}
          {meeting.notes === "writing" ? null : (
            <IconButton
              size="sm"
              label={t("meetings.close")}
              onClick={() => close.mutate(meeting.id)}
            >
              <X aria-hidden />
            </IconButton>
          )}
        </>
      ) : null}
    </section>
  );
}

/** The person's call over the message box of the Bot's chat, until they closed or read it. */
export function ChatCall({ botId, name }: { botId: string; name: string }) {
  const { meeting, now } = useMeetingCard(botId);
  return meeting ? <CallCard inChat meeting={meeting} now={now} name={name} /> : null;
}
