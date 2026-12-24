import type { Invitation } from "@novogent/api/schemas/access";
import {
  invitationLink,
  type InvitationInput,
  useInvitationForm,
  useInvitations,
  useInvitationTime,
  useInvitationWords,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { useId, useRef, useState } from "react";

import { BotFace } from "@/components/bot-face";
import { Sheet } from "@/components/bot-page/sheet";
import { NO_ACCESS, RightsCard } from "@/components/company/bot-access";
import { ListGroup } from "@/components/settings/list";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError, Notice } from "@/components/states";

/** The links made so far: every one for an owner, their own for anyone else who may invite. */
export function InvitationList() {
  const { t } = useTranslation();
  const { list, failure, revoking, revoke } = useInvitations();
  return (
    <div data-invitations className="space-y-3">
      {failure ? <Notice tone="danger">{t(failure)}</Notice> : null}
      {list.isPending ? (
        <ListSkeleton rows={2} />
      ) : list.isError ? (
        <LoadError message={t("invitations.loadError")} onRetry={() => void list.refetch()} />
      ) : (
        <ListGroup title={t("invitations.listTitle")}>
          {list.data.length === 0 ? (
            <li className="px-4 py-3 text-subhead text-ink-2">{t("invitations.empty")}</li>
          ) : (
            list.data.map((invitation) => (
              <InvitationRow
                key={invitation.id}
                invitation={invitation}
                revoking={revoking(invitation.id)}
                onRevoke={() => revoke(invitation.id)}
              />
            ))
          )}
        </ListGroup>
      )}
    </div>
  );
}

function InvitationRow({
  invitation,
  revoking,
  onRevoke,
}: {
  invitation: Invitation;
  revoking: boolean;
  onRevoke: () => void;
}) {
  const { t } = useTranslation();
  const words = useInvitationWords(useShell().roster.rows)(invitation);
  return (
    <li
      data-invitation={invitation.status}
      className="flex min-h-13 items-center gap-3 px-4 py-3 not-first:separator-t"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-medium">{words.title}</p>
        <p
          className={`text-footnote ${invitation.status === "pending" ? "text-ink" : "text-ink-2"}`}
        >
          {words.status}
        </p>
        {words.gives ? (
          <p data-invited className="text-footnote text-pretty text-ink-2">
            {words.gives}
          </p>
        ) : null}
        <p className="text-caption text-ink-2">{words.created}</p>
      </div>
      {invitation.status === "pending" ? (
        <Button variant="quietDanger" size="sm" onClick={onRevoke} busy={revoking}>
          {t("invitations.revoke")}
        </Button>
      ) : null}
    </li>
  );
}

/** Making a link: whom it is for and the Bots it opens, then the link itself in its place. */
export function InviteSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="wide"
      title={t("invitations.open")}
      description={t("invitations.intro")}
    >
      <Invite />
    </Sheet>
  );
}

function Invite() {
  const { t } = useTranslation();
  const { created, failure, creating, create } = useInvitations();
  if (created) return <CreatedLink token={created.token} expiresAt={created.expiresAt} />;
  return (
    <div className="space-y-3">
      <InviteForm creating={creating} onCreate={create} />
      {failure ? <Notice tone="danger">{t(failure)}</Notice> : null}
    </div>
  );
}

function InviteForm({
  creating,
  onCreate,
}: {
  creating: boolean;
  onCreate: (input: InvitationInput) => void;
}) {
  const { t } = useTranslation();
  const firstId = useId();
  const form = useInvitationForm(useShell().roster.rows);
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onCreate(form.input());
      }}
    >
      <Field id="invitation-label" label={t("invitations.label")} hint={t("invitations.labelHint")}>
        {({ id, describedBy }) => (
          <Input
            id={id}
            value={form.label}
            maxLength={80}
            autoComplete="off"
            onChange={(event) => form.setLabel(event.target.value)}
            aria-describedby={describedBy}
          />
        )}
      </Field>
      {form.rows.length > 0 ? (
        <fieldset data-invited-bots className="min-w-0 space-y-2">
          <legend className="px-1 text-footnote font-medium text-ink-2">
            {t("invitations.bots")}
          </legend>
          <p className="px-1 text-footnote text-pretty text-ink-2">{t("invitations.botsHint")}</p>
          <ul className="card overflow-hidden">
            {form.rows.map(({ id, bot, can }) => (
              <RightsCard
                key={id}
                id={`bot:${id}`}
                title={bot.name}
                mark={
                  <span className="shrink-0">
                    <BotFace botId={id} hue={hueForBot(bot)} size={28} />
                  </span>
                }
                rights={form.given[id] ?? NO_ACCESS}
                offered={can}
                switchLabel={(right) =>
                  t(`company.access.switch.${right}`, { person: form.person, bot: bot.name })
                }
                onChange={(rights) => form.give(id, rights)}
              />
            ))}
          </ul>
        </fieldset>
      ) : null}
      {form.first ? (
        <div className="space-y-1.5">
          <label htmlFor={firstId} className="block px-1 text-footnote font-medium text-ink-2">
            {t("invitations.first")}
          </label>
          <Select
            id={firstId}
            name="primary-bot"
            value={form.first.value}
            options={form.first.options}
            onValueChange={form.first.set}
          />
        </div>
      ) : null}
      <Button type="submit" variant="primary" size="form" busy={creating}>
        {creating ? t("invitations.creating") : t("invitations.create")}
      </Button>
    </form>
  );
}

/** The new link, shown once: the server keeps only its hash and cannot show it again. */
function CreatedLink({ token, expiresAt }: { token: string; expiresAt: Date }) {
  const { t } = useTranslation();
  const formatTime = useInvitationTime();
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const link = invitationLink(window.location.origin, token);

  const copy = () => {
    // The clipboard needs a secure context; on a plain-http LAN address the selected text is the fallback.
    const select = () => input.current?.select();
    if (!navigator.clipboard) return select();
    navigator.clipboard.writeText(link).then(() => setCopied(true), select);
  };

  return (
    <section
      data-invitation-link
      aria-labelledby="invitation-ready"
      className="animate-rise rounded-xl bg-accent-soft p-4"
    >
      <h3 id="invitation-ready" className="text-body font-semibold">
        {t("invitations.readyTitle")}
      </h3>
      <p className="mt-1 text-subhead text-ink-2">{t("invitations.readyNote")}</p>
      <Input
        ref={input}
        readOnly
        value={link}
        aria-label={t("invitations.link")}
        onFocus={(event) => event.target.select()}
        className="mt-3 bg-elevated font-mono text-footnote"
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-footnote text-ink-2">
          {t("invitations.expires", { time: formatTime(expiresAt) })}
        </p>
        <Button variant="primary" onClick={copy}>
          <span aria-live="polite">{copied ? t("invitations.copied") : t("invitations.copy")}</span>
        </Button>
      </div>
    </section>
  );
}
