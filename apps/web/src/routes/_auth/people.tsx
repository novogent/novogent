import type { CompanyPerson } from "@novogent/api/schemas/people";
import { dateFormat } from "@novogent/core";
import {
  useAccessState,
  useAccessStatus,
  usePeople,
  usePersonLine,
  useWebhooksLeft,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { UserPlus } from "lucide-react";
import { useState } from "react";

import { Page } from "@/components/page";
import { InvitationList, InviteSheet } from "@/components/people/invitations";
import { PersonSheet } from "@/components/people/person-sheet";
import { PersonMark } from "@/components/person-mark";
import { ButtonRow, LinkRow, ListGroup } from "@/components/settings/list";
import { AccessUnread } from "@/components/settings/owner-only";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { authClient } from "@/lib/auth-client";
import { useBotNames } from "@/lib/use-bot-names";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/people")({
  component: PeopleScreen,
});

/**
 * Everyone with an account, each opening their role, permissions, Bots and account, and the links
 * that bring new people in. Somebody an owner lets invite sees their own links alone.
 */
function PeopleScreen() {
  const { t } = useTranslation();
  const { owner, may, isPending, unread, retry } = useAccessStatus();
  const [inviting, setInviting] = useState(false);
  const invites = may("invite");
  return (
    <Page
      title={t("people.title")}
      intro={isPending || !invites ? undefined : t(owner ? "people.intro" : "people.introInviter")}
      back={{ to: "/settings/company" }}
      aside={
        invites ? (
          <Button
            data-invite
            variant="primary"
            icon={<UserPlus aria-hidden />}
            onClick={() => setInviting(true)}
          >
            {t("invitations.open")}
          </Button>
        ) : undefined
      }
      together
    >
      {isPending ? (
        <ListSkeleton label={t("common.loading")} rows={4} />
      ) : unread ? (
        <AccessUnread retry={retry} />
      ) : !invites ? (
        <EmptyState id="people-forbidden">{t("people.forbidden")}</EmptyState>
      ) : (
        <>
          {owner ? <Accounts /> : null}
          {owner ? <WebhooksLeft /> : null}
          <InvitationList />
          <InviteSheet open={inviting} onOpenChange={setInviting} />
        </>
      )}
    </Page>
  );
}

function Accounts() {
  const { t, i18n } = useTranslation();
  const { list, everyone, open, closed, lastOwner } = usePeople(true);
  const access = useAccessState(true);
  const chart = useQuery(orpc.organization.chart.queryOptions());
  const self = authClient.useSession().data?.user.id;
  const [shown, setShown] = useState<string | null>(null);
  const members = chart.data?.members ?? [];
  const line = usePersonLine(members);
  const date = dateFormat(i18n.language, { day: "numeric", month: "long", year: "numeric" });
  const picked = everyone.find(({ id }) => id === shown);

  if (list.isPending) return <ListSkeleton label={t("common.loading")} rows={4} />;
  if (list.isError)
    return <LoadError message={t("people.loadError")} onRetry={() => void list.refetch()} />;

  const row = (person: CompanyPerson, subtitle: string) => (
    <ButtonRow
      key={person.id}
      id={`person-${person.id}`}
      icon={
        <PersonMark
          name={person.name}
          picture={person.picture}
          className="size-8 bg-fill-2 text-subhead text-ink-2"
        />
      }
      title={person.id === self ? t("people.you", { name: person.name }) : person.name}
      subtitle={subtitle}
      wrap
      chevron
      onClick={() => setShown(person.id)}
    />
  );
  return (
    <>
      <ListGroup title={t("people.list")}>
        {open.map((person) => row(person, line(person, access.data)))}
      </ListGroup>
      {closed.length > 0 ? (
        <ListGroup title={t("people.closed")}>
          {closed.map((person) =>
            row(
              person,
              person.closedAt
                ? t("people.closedSince", { date: date.format(person.closedAt) })
                : person.email,
            ),
          )}
        </ListGroup>
      ) : null}
      {picked ? (
        <PersonSheet
          key={picked.id}
          person={picked}
          members={members}
          last={lastOwner(picked)}
          own={picked.id === self}
          onClose={() => setShown(null)}
        />
      ) : null}
    </>
  );
}

/**
 * The routines somebody who is no owner any more can still start, because they know the webhook's
 * secret. Each row opens its routine, where a new secret ends that and takes the row away.
 */
function WebhooksLeft() {
  const { t } = useTranslation();
  const botName = useBotNames();
  const { failed, retry, rows } = useWebhooksLeft();
  if (failed) return <LoadError message={t("transfer.webhooks.unknown")} onRetry={retry} />;
  if (rows.length === 0) return null;
  return (
    <ListGroup title={t("transfer.webhooks.title")} footer={t("transfer.webhooks.explain")}>
      {rows.map(({ botId, routineId, name }) => (
        <LinkRow
          key={`${botId}/${routineId}`}
          id={`webhook-left-${routineId}`}
          to="/bots/$botId/routines/$routineId"
          params={{ botId, routineId }}
          title={name}
          subtitle={botName(botId)}
        />
      ))}
    </ListGroup>
  );
}
