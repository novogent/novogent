import { mailSetUpGaps, useMailSetUp, type MailSetUp } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useId, useState } from "react";

import { SecretField, TextField } from "@/components/connections/fields";
import { Notice } from "@/components/states";

const PLAIN = { autoComplete: "off", autoCapitalize: "off", spellCheck: false } as const;

/**
 * Gives a Bot the address of a mailbox its owner has. A service the app knows needs only the
 * address and the password; for any other the owner names the two servers.
 */
export function MailSetUpForm({
  botId,
  name,
  mailbox = "",
  address = "",
  onDone,
  onCancel,
}: {
  botId: string;
  name: string;
  mailbox?: string;
  /** The other address people write to, when it is not the mailbox. */
  address?: string;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const heading = useId();
  const [form, setForm] = useState<MailSetUp>({
    mailbox,
    address,
    password: "",
    imap: "",
    smtp: "",
  });
  const [tried, setTried] = useState(false);
  const { setUp, problem } = useMailSetUp(botId, name, onDone);
  const gaps = mailSetUpGaps(form);
  const field = (key: keyof MailSetUp) => ({
    value: form[key],
    onChange: (value: string) => setForm((was) => ({ ...was, [key]: value })),
  });
  const invalid = (wrong: boolean) => (tried && wrong ? t("mail.setUp.invalid") : null);
  return (
    <form
      id="mail-set-up"
      aria-labelledby={heading}
      noValidate
      autoComplete="off"
      className="card space-y-4 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!setUp.isPending && !gaps.mailbox && !gaps.address && !gaps.incomplete)
          setUp.mutate(form);
      }}
    >
      <div>
        <h2 id={heading} className="font-heading text-title">
          {t(mailbox ? "mail.setUp.change" : "mail.setUp.title")}
        </h2>
        <p className="mt-1 text-subhead text-pretty text-ink-2">{t("mail.setUp.note", { name })}</p>
      </div>
      <TextField
        id="mail-mailbox"
        label={t("mail.setUp.mailbox")}
        hint={t("mail.setUp.mailboxHint")}
        error={invalid(gaps.mailbox)}
        inputMode="email"
        maxLength={254}
        {...PLAIN}
        {...field("mailbox")}
      />
      <SecretField
        id="mail-password"
        label={t("mail.setUp.password")}
        hint={t("mail.setUp.passwordHint")}
        maxLength={1000}
        {...field("password")}
      />
      {/* A half-typed address is of no known service either, so the servers wait for a whole one. */}
      {gaps.known || gaps.mailbox ? null : (
        <>
          <TextField
            id="mail-imap"
            label={t("mail.setUp.imap")}
            maxLength={253}
            {...PLAIN}
            {...field("imap")}
          />
          <TextField
            id="mail-smtp"
            label={t("mail.setUp.smtp")}
            hint={t("mail.setUp.serverHint")}
            maxLength={253}
            {...PLAIN}
            {...field("smtp")}
          />
        </>
      )}
      <TextField
        id="mail-address"
        label={t("mail.setUp.other")}
        hint={t("mail.setUp.otherHint")}
        error={invalid(gaps.address)}
        inputMode="email"
        maxLength={254}
        {...PLAIN}
        {...field("address")}
      />
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p role="status" className="min-w-0 flex-1 text-footnote text-ink-2">
          {setUp.isPending ? t("mail.setUp.working") : null}
        </p>
        {onCancel ? (
          <Button variant="quiet" disabled={setUp.isPending} onClick={onCancel}>
            {t("messaging.cancel")}
          </Button>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          busy={setUp.isPending}
          disabled={!form.mailbox.trim() || gaps.incomplete}
        >
          {t("mail.setUp.submit")}
        </Button>
      </div>
    </form>
  );
}
