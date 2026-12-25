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
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { useQuery } from "@tanstack/react-query";
import { UserPlus } from "lucide-react-native";
import { useState } from "react";

import { useBotNames } from "@/components/company/rule-change";
import { PersonMark } from "@/components/marks";
import { InvitationList, InviteSheet } from "@/components/people/invitations";
import { PersonSheet } from "@/components/people/person-sheet";
import { AccessUnread } from "@/components/settings/owner-only";
import { back, go } from "@/lib/go";
import { useSession } from "@/lib/session";

/**
 * Everyone with an account, each opening their role, permissions, Bots and account, and the links
 * that bring new people in. Somebody an owner lets invite sees their own links alone.
 */
export default function PeopleScreen() {
  const { t } = useTranslation();
  const { owner, may, isPending, unread, retry } = useAccessStatus();
  const [inviting, setInviting] = useState(false);
  const invites = may("invite");
  return (
    <Page
      title={t("people.title")}
      intro={invites ? t(owner ? "people.intro" : "people.introInviter") : undefined}
      onBack={() => back("/settings/company")}
    >
      {isPending ? (
        <ListSkeleton rows={4} />
      ) : unread ? (
        <AccessUnread retry={retry} />
      ) : !invites ? (
        <EmptyState title={t("people.forbidden")} />
      ) : (
        <>
          <Button
            testID="invite"
            variant="primary"
            size="lg"
            icon={UserPlus}
            onPress={() => setInviting(true)}
          >
            {t("invitations.open")}
          </Button>
          {owner ? <Accounts /> : null}
          {owner ? <WebhooksLeft /> : null}
          <InvitationList />
          <InviteSheet open={inviting} onClose={() => setInviting(false)} />
        </>
      )}
    </Page>
  );
}

function Accounts() {
  const { t, i18n } = useTranslation();
  const { orpc, person: self } = useSession();
  const { list, everyone, open, closed, lastOwner } = usePeople(true);
  const access = useAccessState(true);
  const chart = useQuery(orpc.organization.chart.queryOptions());
  const [shown, setShown] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const members = chart.data?.members ?? [];
  const line = usePersonLine(members);
  const date = dateFormat(i18n.language, { day: "numeric", month: "long", year: "numeric" });
  const picked = everyone.find(({ id }) => id === shown);

  if (list.isPending) return <ListSkeleton rows={4} />;
  if (list.isError)
    return <LoadError message={t("people.loadError")} onRetry={() => void list.refetch()} />;

  const row = (person: CompanyPerson, subtitle: string) => (
    <Row
      key={person.id}
      testID={`person-${person.id}`}
      leading={<PersonMark name={person.name} picture={person.picture} size={32} />}
      title={person.id === self.id ? t("people.you", { name: person.name }) : person.name}
      subtitle={subtitle}
      opens
      onPress={() => {
        setShown(person.id);
        setSheet(true);
      }}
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
          open={sheet}
          person={picked}
          members={members}
          last={lastOwner(picked)}
          own={picked.id === self.id}
          onClose={() => setSheet(false)}
        />
      ) : null}
    </>
  );
}

/** The routines a former owner can still start; each row opens its routine, where a new secret ends it. */
function WebhooksLeft() {
  const { t } = useTranslation();
  const botName = useBotNames();
  const { failed, retry, rows } = useWebhooksLeft();
  if (failed) return <LoadError message={t("transfer.webhooks.unknown")} onRetry={retry} />;
  if (rows.length === 0) return null;
  return (
    <ListGroup title={t("transfer.webhooks.title")} footer={t("transfer.webhooks.explain")}>
      {rows.map(({ botId, routineId, name }) => (
        <Row
          key={`${botId}/${routineId}`}
          testID={`webhook-left-${routineId}`}
          title={name}
          subtitle={botName(botId)}
          opens
          onPress={() => go(`/bots/${botId}/routines/${routineId}`)}
        />
      ))}
    </ListGroup>
  );
}
