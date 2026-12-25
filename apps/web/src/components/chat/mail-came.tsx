import type { MailCame } from "@novogent/api/schemas/mail-came";
import { joinList, useTranslation } from "@novogent/i18n";
import { Mail } from "lucide-react";

import { PersonBubble } from "./bubbles";

/** A mail a person sent to the Bot: who, about what, and the words they wrote in it themselves. */
export function MailCameLine({ mail, dimmed }: { mail: MailCame; dimmed: boolean }) {
  const { t, i18n } = useTranslation();
  const { by, subject, words, files } = mail;
  return (
    <div data-mail-came={mail.id} className={`flex flex-col gap-2 ${dimmed ? "opacity-40" : ""}`}>
      <p className="flex items-center justify-center gap-2 text-footnote text-ink-2">
        <Mail aria-hidden className="size-3.5 flex-none" />
        <span className="min-w-0 truncate" data-wake="mail">
          {subject
            ? t("mail.chat.line", { name: by, subject })
            : t("mail.chat.noSubject", { name: by })}
        </span>
      </p>
      {files.length > 0 ? (
        <p className="text-center text-footnote break-words text-ink-2">
          {t("mail.chat.files", { files: joinList(files, i18n.language) })}
        </p>
      ) : null}
      {words ? (
        <div className="flex justify-end">
          <PersonBubble text={words} />
        </div>
      ) : null}
    </div>
  );
}
