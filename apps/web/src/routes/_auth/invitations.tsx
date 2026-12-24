import type { Invitation, InvitedBot } from "@novogent/api/schemas/access";
import type { BotRights } from "@novogent/api/schemas/company";
import { dateFormat } from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { hueForBot } from "@novogent/tokens";
import { Field, Input } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useId, useRef, useState } from "react";

import { BotFace } from "@/components/bot-face";
import { NO_ACCESS, RightsCard } from "@/components/company/bot-access";
import { Page } from "@/components/page";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";
import { errorKey } from "@novogent/core/queries";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/invitations")({
  component: InvitationsScreen,
});

/** A refusal the server meant (signed out, not the superadmin) is final; only failures retry. */
const retryTransient = (count: number, error: Error) =>
  !(error instanceof ORPCError && error.status < 500) && count < 3;

function InvitationsScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const list = useQuery({
    ...orpc.invitations.list.queryOptions(),
    retry: retryTransient,
    meta: { ownErrorState: true },
  });
  const [created, setCreated] = useState<{ token: string; expiresAt: Date } | null>(null);
  const [failure, setFailure] = useState<ReturnType<typeof errorKey> | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.invitations.list.key() });
  const fail = (error: Error) =>
    setFailure(errorKey(error instanceof ORPCError ? error.code : undefined));

  const create = useMutation(
    orpc.invitations.create.mutationOptions({
      onMutate: () => setFailure(null),
      onSuccess: (result) => {
        setCreated({ token: result.token, expiresAt: result.invitation.expiresAt });
        void refresh();
      },
      onError: fail,
    }),
  );
  const revoke = useMutation(
    orpc.invitations.revoke.mutationOptions({
      onMutate: () => setFailure(null),
      onSuccess: () => void refresh(),
      onError: fail,
    }),
  );
  const forbidden = list.error instanceof ORPCError && list.error.code === "FORBIDDEN";

  return (
    <Page title={t("invitations.title")} intro={t("invitations.intro")} back={{ to: "/" }}>
      {forbidden ? (
        <p role="alert" className="py-16 text-center text-subhead text-ink-2">
          {t("invitations.forbidden")}
        </p>
      ) : (
        <>
          <div className="space-y-4">
            <CreateForm
              // A new link starts the next invitation from nothing.
              key={created?.token}
              creating={create.isPending}
              onCreate={(input) => create.mutate(input)}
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
                    revoking={revoke.isPending && revoke.variables?.id === invitation.id}
                    onRevoke={() => revoke.mutate({ id: invitation.id })}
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

/** The choice "the person picks": no Bot has an empty ID. */
const THEY_CHOOSE = "";

function CreateForm({
  creating,
  onCreate,
}: {
  creating: boolean;
  onCreate: (input: { label?: string; bots: InvitedBot[]; primaryBot: string | null }) => void;
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const firstId = useId();
  const [label, setLabel] = useState("");
  const [given, setGiven] = useState<Record<string, BotRights>>({});
  const [first, setFirst] = useState(THEY_CHOOSE);
  const bots = roster.rows.flatMap(({ id }) => {
    const rights = given[id];
    return rights && Object.values(rights).some(Boolean) ? [{ botId: id, rights }] : [];
  });
  const open = roster.rows.filter(({ id }) => given[id]?.message);
  const primary = open.some(({ id }) => id === first) ? first : THEY_CHOOSE;
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        onCreate({ label: label.trim() || undefined, bots, primaryBot: primary || null });
      }}
    >
      <Field id="invitation-label" label={t("invitations.label")} hint={t("invitations.labelHint")}>
        {({ id, describedBy }) => (
          <Input
            id={id}
            value={label}
            maxLength={80}
            autoComplete="off"
            onChange={(event) => setLabel(event.target.value)}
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
                rights={given[id] ?? NO_ACCESS}
                switchLabel={(right) =>
                  t(`company.access.switch.${right}`, {
                    person: label.trim() || t("invitations.newPerson"),
                    bot: bot.name,
                  })
                }
                onChange={(rights) => setGiven((all) => ({ ...all, [id]: rights }))}
              />
            ))}
          </ul>
        </fieldset>
      ) : null}
      {open.length > 1 ? (
        <div className="space-y-1.5">
          <label htmlFor={firstId} className="block px-4 text-footnote font-semibold text-ink-2">
            {t("invitations.first")}
          </label>
          <Select
            id={firstId}
            name="primary-bot"
            value={primary}
            options={[
              { value: THEY_CHOOSE, label: t("invitations.theyChoose") },
              ...open.map(({ id, bot }) => ({ value: id, label: bot.name })),
            ]}
            onValueChange={setFirst}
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
  const formatTime = useTimeFormat();
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const url = new URL("/login", window.location.origin);
  url.searchParams.set("invite", token);
  const link = url.toString();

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
  const { t, i18n } = useTranslation();
  const formatTime = useTimeFormat();
  const { rows } = useShell().roster;
  const names = invitation.bots.flatMap(
    ({ botId }) => rows.find(({ id }) => id === botId)?.bot.name ?? [],
  );
  const status = {
    pending: () => t("invitations.pending", { time: formatTime(invitation.expiresAt) }),
    used: () =>
      invitation.usedBy
        ? t("invitations.used", { name: invitation.usedBy.name })
        : t("invitations.usedUnknown"),
    expired: () => t("invitations.expired"),
    revoked: () => t("invitations.revoked"),
  }[invitation.status]();

  return (
    <li className="flex min-h-13 items-center gap-3 px-4 py-3 not-first:separator-t">
      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-medium">
          {invitation.label ?? t("invitations.untitled")}
        </p>
        <p
          className={`text-footnote ${invitation.status === "pending" ? "text-ink" : "text-ink-2"}`}
        >
          {status}
        </p>
        {names.length > 0 ? (
          <p data-invited className="text-footnote text-pretty text-ink-2">
            {t("invitations.gives", { names: joinList(names, i18n.language) })}
          </p>
        ) : null}
        <p className="text-caption text-ink-2">
          {t("invitations.created", { time: formatTime(invitation.createdAt) })}
        </p>
      </div>
      {invitation.status === "pending" ? (
        <Button variant="quietDanger" size="sm" onClick={onRevoke} busy={revoking}>
          {t("invitations.revoke")}
        </Button>
      ) : null}
    </li>
  );
}

/** A short date and time as the reader's language writes it; invitations live for days, not years. */
function useTimeFormat(): (date: Date) => string {
  const { i18n } = useTranslation();
  const format = dateFormat(i18n.language, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return (date) => format.format(date);
}
