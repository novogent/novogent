import type { MailNotice } from "@novogent/api/schemas/mail";
import { useMailNotice } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Link } from "@tanstack/react-router";
import { MailWarning } from "lucide-react";

import { useBotNames } from "@/lib/use-bot-names";

/**
 * Mail in the person's name that started nothing or whose answer did not go, one card each. The
 * server answers none of it by mail, because somebody else may have written it.
 */
export function MailNotices({ notices }: { notices: readonly MailNotice[] }) {
  const { t } = useTranslation();
  if (notices.length === 0) return null;
  return (
    <ul id="for-you-mail" aria-label={t("mail.notice.list")} className="flex flex-col gap-3">
      {notices.map((notice) => (
        <MailNoticeCard key={notice.id} notice={notice} />
      ))}
    </ul>
  );
}

function MailNoticeCard({ notice }: { notice: MailNotice }) {
  const { t } = useTranslation();
  const { title, body, line, see } = useMailNotice(notice, useBotNames()(notice.botId));
  return (
    <li data-mail-notice={notice.what} className="card flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-9 flex-none place-items-center rounded-full bg-highlight text-highlight-ink"
        >
          <MailWarning className="size-4.5" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-subhead font-medium text-pretty break-words compact:text-title">
            {title}
          </p>
          <p className="mt-0.5 text-footnote text-pretty break-words text-ink-2">{line}</p>
          <p className="mt-1.5 text-subhead text-pretty">{body}</p>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {notice.topic ? (
          <Link
            to="/bots/$botId"
            params={{ botId: notice.botId }}
            search={{ topic: notice.topic }}
            className={buttonVariants()}
          >
            {t("chat.pins.show")}
          </Link>
        ) : null}
        <Button
          variant="primary"
          data-action="see-mail"
          busy={see.isPending}
          onClick={() => see.mutate()}
        >
          {t("mail.notice.seen")}
        </Button>
      </div>
    </li>
  );
}
