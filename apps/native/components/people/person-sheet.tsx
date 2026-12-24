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
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Loaded } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { useState } from "react";
import { View } from "react-native";

import { PairCard } from "@/components/company/bot-access";
import { MemberMark } from "@/components/company/organization";
import { Block } from "@/components/settings/server-parts";
import { useShell } from "@/components/shell/shell-context";

/**
 * One person for an owner: their role, what they may do in the workspace, their Bots and closing
 * their account. Every control saves at once and is in the change log with its undo.
 */
export function PersonSheet({
  open,
  person,
  members,
  last,
  own,
  onClose,
}: {
  open: boolean;
  person: CompanyPerson;
  members: readonly OrgMember[];
  /** The one owner left, whose role and account stay. */
  last: boolean;
  /** Whether it is the reader, who cannot close their own account. */
  own: boolean;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={person.name}>
      <View testID={`person-sheet-${person.id}`} className="gap-5 px-4 pb-2">
        <Text size="subhead" tone="ink-2" className="px-1">
          {person.email}
        </Text>
        {person.closedAt === null ? (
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
      </View>
    </Sheet>
  );
}

function Role({ person, last }: { person: CompanyPerson; last: boolean }) {
  const { t } = useTranslation();
  const { checked, set } = useOwnerSwitch(person);
  return (
    <View className="gap-2">
      {last ? null : (
        <Segmented
          legend={t("people.role.label")}
          surface="ground"
          value={checked ? "owner" : "member"}
          onChange={(value) => set(value === "owner")}
          options={(["member", "owner"] as const).map((value) => ({
            value,
            label: t(`people.role.${value}`),
          }))}
        />
      )}
      <Text size="footnote" tone="ink-2" className="px-1">
        {t(last ? "people.role.last" : `people.role.${checked ? "owner" : "member"}Hint`)}
      </Text>
    </View>
  );
}

function PersonPermissions({ person }: { person: CompanyPerson }) {
  const { t } = useTranslation();
  const { busy, on, change } = usePersonPermissions(person);
  return (
    <ListGroup title={t("people.permissions.title")}>
      {PERMISSIONS.map((permission) => (
        <Row
          key={permission}
          title={t(`people.permissions.${permission}`)}
          subtitle={t(`people.hints.${permission}`)}
          trailing={
            <Switch
              testID={`permission-${permission}`}
              checked={on(permission)}
              busy={busy}
              label={t(`people.switch.${permission}`, { name: person.name })}
              onCheckedChange={(next) => change(permission, next)}
            />
          }
        />
      ))}
    </ListGroup>
  );
}

function PersonBots({ person, members }: { person: CompanyPerson; members: readonly OrgMember[] }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const access = useAccessState(true);
  const [query, setQuery] = useState("");
  const member = members.find(({ kind, ref }) => kind === "person" && ref === person.id);
  if (!member) return null;
  const { bots, searchable } = accessOthers(members, member, query);
  return (
    <View className="gap-2">
      {searchable ? (
        <SearchField label={t("company.access.search")} value={query} onChange={setQuery} />
      ) : null}
      <Loaded query={access} failed={t("company.access.loadError")}>
        {(state) => (
          <ListGroup title={t("company.access.bots")} footer={t("company.access.keepsApart")}>
            {bots.length === 0 ? (
              <Row title={t("company.access.noBots")} />
            ) : (
              bots.map((bot) => (
                <PairCard
                  key={bot.key}
                  state={state}
                  person={member}
                  bot={bot}
                  title={bot}
                  mark={
                    <MemberMark
                      member={bot}
                      bot={roster.rows.find(({ id }) => id === bot.ref)?.bot}
                    />
                  }
                />
              ))
            )}
          </ListGroup>
        )}
      </Loaded>
    </View>
  );
}

/** Closing the account or opening it again. The last owner's and the reader's own stay open. */
function Account({ person, own, last }: { person: CompanyPerson; own: boolean; last: boolean }) {
  const { t } = useTranslation();
  const { busy, set } = useAccountOpen(person);
  const open = person.closedAt === null;
  if (last) return null;
  if (own)
    return (
      <Text size="footnote" tone="ink-2" className="px-1">
        {t("people.close.own")}
      </Text>
    );
  return (
    <ListGroup>
      <Block>
        <Text size="footnote" tone="ink-2">
          {t(open ? "people.close.hint" : "people.close.reopenHint")}
        </Text>
        <Button
          testID={open ? "account-close" : "account-reopen"}
          variant={open ? "quietDanger" : "secondary"}
          busy={busy}
          onPress={() => set(!open)}
        >
          {t(open ? "people.close.title" : "people.close.reopen")}
        </Button>
      </Block>
    </ListGroup>
  );
}
