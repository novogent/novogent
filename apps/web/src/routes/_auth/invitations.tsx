import type { Invitation } from "@novogent/api/schemas/access";
import {
  invitationLink,
  useInvitationForm,
  useInvitations,
  useInvitationTime,
  useInvitationWords,
  type InvitationInput,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { hueForBot } from "@novogent/tokens";
import { Field, Input } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { createFileRoute } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";

import { BotFace } from "@/components/bot-face";
import { NO_ACCESS, RightsCard } from "@/components/company/bot-access";
import { Page } from "@/components/page";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";

export const Route = createFileRoute("/_auth/invitations")({
  component: InvitationsScreen,
});

function InvitationsScreen() {
  const { t } = useTranslation();
  const { roster } = useShell();
  const { list, forbidden, created, failure, creating, create, revoking, revoke } =
    useInvitations();

  return (
    <Page title={t("invitations.title")} intro={t("invitations.intro")} back={{ to: "/" }} together>
      {forbidden ? (
        <p role="alert" className="py-16 text-center text-subhead text-ink-2">
          {t("invitations.forbidden")}
        </p>
      ) : roster.status === "loading" ? (
        <ListSkeleton rows={5} />
      ) : (
        <>
          <div className="space-y-4">
            <CreateForm
              // A new link starts the next invitation from nothing.
              key={created?.token}
              creating={creating}
              onCreate={create}
            />
            {created ? (
              <CreatedLink
                key={created.token}
                token={created.token}
                expiresAt={created.expiresAt}
              />
            ) : null}
            {failure ? <Notice tone="danger">{t(failure)}</Notice> : null}
          </div>

          {/* Not a ListGroup: its section would put the Revoke buttons beside Copy in the one
              section the smoke spec presses a button in. */}
          <div className="space-y-2">
            <h2 className="px-4 text-footnote font-semibold text-ink-2">
              {t("invitations.listTitle")}
            </h2>
            {list.isPending ? (
              <ListSkeleton rows={2} />
            ) : list.isError ? (
              <LoadError message={t("invitations.loadError")} onRetry={() => void list.refetch()} />
            ) : list.data.length === 0 ? (
              <EmptyState>{t("invitations.empty")}</EmptyState>
            ) : (
              <ul className="card overflow-hidden">
                {list.data.map((invitation) => (
                  <InvitationRow
                    key={invitation.id}
                    invitation={invitation}
                    revoking={revoking(invitation.id)}
                    onRevoke={() => revoke(invitation.id)}
                  />
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </Page>
  );
}

function CreateForm({
  creating,
  onCreate,
}: {
  creating: boolean;
  onCreate: (input: InvitationInput) => void;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const firstId = useId();
  const form = useInvitationForm(roster.rows);
  return (
    <form
      className="space-y-3"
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
      {roster.rows.length > 0 ? (
        <fieldset data-invited-bots className="min-w-0 space-y-2">
          <legend className="px-4 text-footnote font-semibold text-ink-2">
            {t("invitations.bots")}
          </legend>
          <p className="px-4 text-footnote text-pretty text-ink-2">{t("invitations.botsHint")}</p>
          <ul className="card overflow-hidden">
            {roster.rows.map(({ id, bot }) => (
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
                switchLabel={(right) =>
                  t(`company.access.switch.${right}`, {
                    person: form.person,
                    bot: bot.name,
                  })
                }
                onChange={(rights) => form.give(id, rights)}
              />
            ))}
          </ul>
        </fieldset>
      ) : null}
      {form.first ? (
        <div className="space-y-1.5">
          <label htmlFor={firstId} className="block px-4 text-footnote font-semibold text-ink-2">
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
      <Button type="submit" variant="primary" size="lg" busy={creating}>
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
      aria-labelledby="invitation-ready"
      className="animate-rise rounded-xl bg-accent-soft p-4"
    >
      <h2 id="invitation-ready" className="text-body font-semibold">
        {t("invitations.readyTitle")}
      </h2>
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
    <li className="flex min-h-13 items-center gap-3 px-4 py-3 not-first:separator-t">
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
