import type { AccessState } from "@novogent/api/schemas/bot-access";
import type { OrgMember } from "@novogent/api/schemas/organization";
import { type CompanyPerson, PERMISSIONS } from "@novogent/api/schemas/people";
import {
  accessOthers,
  useAccessState,
  useAccountOpen,
  useOwnerSwitch,
  usePersonPermissions,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { SearchField } from "@novogent/ui/components/search-field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Switch } from "@novogent/ui/components/switch";
import { useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { PairCard } from "@/components/company/bot-access";
import { MemberMark } from "@/components/company/organization";
import { ListGroup, NoteRow, Row } from "@/components/settings/list";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError } from "@/components/states";

/**
 * One person for an owner: their role, what they may do in the workspace, their Bots and closing
 * their account. Every control saves at once and is in the change log with its undo.
 */
export function PersonSheet({
  person,
  members,
  last,
  own,
  onClose,
}: {
  person: CompanyPerson;
  members: readonly OrgMember[];
  /** The one owner left, whose role and account stay. */
  last: boolean;
  /** Whether it is the reader, who cannot close their own account. */
  own: boolean;
  onClose: () => void;
}) {
  const open = person.closedAt === null;
  return (
    <Sheet
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      width="wide"
      title={person.name}
      description={person.email}
    >
      <div data-person-sheet={person.id} className="space-y-5 pt-1">
        {open ? (
          <>
            <Role person={person} last={last} />
            {person.superadmin ? null : (
              <>
                <PersonPermissions person={person} />
                <PersonBots person={person} members={members} />
              </>
            )}
          </>
        ) : null}
        <Account person={person} own={own} last={last} />
      </div>
    </Sheet>
  );
}

function Role({ person, last }: { person: CompanyPerson; last: boolean }) {
  const { t } = useTranslation();
  const { checked, set } = useOwnerSwitch(person);
  const hint = t(last ? "people.role.last" : `people.role.${checked ? "owner" : "member"}Hint`);
  return (
    <div data-role className="space-y-2">
      {last ? null : (
        <Segmented
          legend={t("people.role.label")}
          surface="ground"
          value={checked ? "owner" : "member"}
          onChange={(value) => set(value === "owner")}
          options={(["member", "owner"] as const).map((value) => ({
            value,
            label: t(`people.role.${value}`),
            name: t(`people.role.${value}`),
          }))}
        />
      )}
      <p className="px-1 text-footnote text-pretty text-ink-2">{hint}</p>
    </div>
  );
}

function PersonPermissions({ person }: { person: CompanyPerson }) {
  const { t } = useTranslation();
  const { busy, on, change } = usePersonPermissions(person);
  return (
    <div data-permissions>
      <ListGroup title={t("people.permissions.title")}>
        {PERMISSIONS.map((permission) => (
          <Row
            key={permission}
            id={`permission-${permission}`}
            title={t(`people.permissions.${permission}`)}
            subtitle={t(`people.hints.${permission}`)}
            wrap
            trailing={
              <Switch
                checked={on(permission)}
                busy={busy}
                label={t(`people.switch.${permission}`, { name: person.name })}
                onCheckedChange={(next) => change(permission, next)}
              />
            }
          />
        ))}
      </ListGroup>
    </div>
  );
}

function PersonBots({ person, members }: { person: CompanyPerson; members: readonly OrgMember[] }) {
  const { t } = useTranslation();
  const access = useAccessState(true);
  const [query, setQuery] = useState("");
  const member = members.find(({ kind, ref }) => kind === "person" && ref === person.id);
  if (!member) return null;
  const { bots, searchable } = accessOthers(members, member, query);
  return (
    <div className="space-y-2">
      {searchable ? (
        <SearchField label={t("company.access.search")} value={query} onChange={setQuery} />
      ) : null}
      {access.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : access.isError ? (
        <LoadError
          message={t("company.access.loadError")}
          retry={t("common.retry")}
          onRetry={() => void access.refetch()}
        />
      ) : (
        <Bots state={access.data} member={member} bots={bots} />
      )}
    </div>
  );
}

function Bots({
  state,
  member,
  bots,
}: {
  state: AccessState;
  member: OrgMember;
  bots: readonly OrgMember[];
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  return (
    <ListGroup title={t("company.access.bots")} footer={t("company.access.keepsApart")}>
      {bots.length === 0 ? (
        <li className="px-4 py-3 text-subhead text-ink-2">{t("company.access.noBots")}</li>
      ) : (
        bots.map((bot) => (
          <PairCard
            key={bot.key}
            state={state}
            person={member}
            bot={bot}
            title={bot}
            mark={
              <MemberMark member={bot} bot={roster.rows.find(({ id }) => id === bot.ref)?.bot} />
            }
          />
        ))
      )}
    </ListGroup>
  );
}

/** Closing the account or opening it again. The last owner's and the reader's own stay open. */
function Account({ person, own, last }: { person: CompanyPerson; own: boolean; last: boolean }) {
  const { t } = useTranslation();
  const { busy, set } = useAccountOpen(person);
  const open = person.closedAt === null;
  if (last) return null;
  if (own)
    return <p className="px-1 text-footnote text-pretty text-ink-2">{t("people.close.own")}</p>;
  return (
    <ListGroup>
      <NoteRow title={t(open ? "people.close.title" : "people.close.reopen")}>
        <p>{t(open ? "people.close.hint" : "people.close.reopenHint")}</p>
        <Button
          data-account={open ? "close" : "reopen"}
          variant={open ? "quietDanger" : "secondary"}
          busy={busy}
          onClick={() => set(!open)}
          className={open ? "mt-2 -ms-3" : "mt-2"}
        >
          {t(open ? "people.close.title" : "people.close.reopen")}
        </Button>
      </NoteRow>
    </ListGroup>
  );
}
