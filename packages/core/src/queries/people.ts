import type { AccessState } from "@novogent/api/schemas/bot-access";
import type { OrgMember } from "@novogent/api/schemas/organization";
import { type CompanyPerson, type Permission, PERMISSIONS } from "@novogent/api/schemas/people";
import { joinList, useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useApi } from "./api.ts";

/** Everyone with an account, as an owner manages them; nobody else may read it. */
export function usePeople(owner: boolean) {
  const { orpc } = useApi();
  const list = useQuery({
    ...orpc.people.list.queryOptions(),
    enabled: owner,
    meta: { ownErrorState: true },
  });
  const everyone = list.data ?? [];
  const open = everyone.filter(({ closedAt }) => closedAt === null);
  return {
    list,
    everyone,
    open,
    closed: everyone.filter(({ closedAt }) => closedAt !== null),
    /** Whether this is the one owner left, whose role and account stay. */
    lastOwner: (person: CompanyPerson) =>
      person.superadmin && open.filter(({ superadmin }) => superadmin).length === 1,
  };
}

/** What a person may do, in a line: an owner everything, anyone else their Bots, then the rest. */
export function usePersonLine(members: readonly OrgMember[]) {
  const { t, i18n } = useTranslation();
  return (person: CompanyPerson, access: AccessState | undefined): string => {
    if (person.superadmin) return t("people.everything");
    const theirs = new Set(
      access?.grants.filter(({ userId }) => userId === person.id).map(({ botId }) => botId),
    );
    const bots = members.filter(({ kind, ref }) => kind === "bot" && theirs.has(ref));
    return [
      bots.length > 0
        ? joinList(
            bots.map(({ name }) => name),
            i18n.language,
          )
        : access && t("company.access.noBotYet"),
      ...PERMISSIONS.filter((each) => person.permissions[each]).map((each) =>
        t(`people.permissions.${each}`),
      ),
    ]
      .filter(Boolean)
      .join(" · ");
  };
}

/** Writes one change to a person and shows the list the server answers with. */
function usePersonWrite<Input>({
  write,
  done,
  failed,
}: {
  write: (input: Input) => Promise<CompanyPerson[]>;
  done?: (input: Input) => void;
  failed: (code: string | undefined) => string;
}) {
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: (people, input) => {
      queryClient.setQueryData(orpc.people.list.queryKey(), people);
      for (const key of [
        orpc.company.audit.key(),
        orpc.organization.chart.key(),
        orpc.invitations.list.key(),
      ])
        void queryClient.invalidateQueries({ queryKey: key });
      done?.(input);
    },
    onError: (error) => {
      tell({ tone: "error", text: failed(error instanceof ORPCError ? error.code : undefined) });
      void queryClient.invalidateQueries({ queryKey: orpc.people.list.key() });
    },
  });
}

/** What a person may do in the workspace beside their Bots; each switch saves at once. */
export function usePersonPermissions(person: CompanyPerson) {
  const { t } = useTranslation();
  const { client } = useApi();
  const save = usePersonWrite({
    write: (permissions: CompanyPerson["permissions"]) =>
      client.people.setPermissions({
        userId: person.id,
        permissions,
        expected: person.permissions,
      }),
    failed: (code) => t(code === "CONFLICT" ? "people.changedMeanwhile" : "people.saveFailed"),
  });
  const shown = save.isPending ? save.variables : person.permissions;
  return {
    busy: save.isPending,
    on: (permission: Permission) => shown[permission],
    change: (permission: Permission, on: boolean) =>
      save.mutate({ ...person.permissions, [permission]: on }),
  };
}

/** Closes a person's account or opens it again; the notice of a closed one carries the undo. */
export function useAccountOpen(person: CompanyPerson) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const set = usePersonWrite({
    write: (open: boolean) => client.people.setOpen({ userId: person.id, open }),
    done: (open) =>
      tell(
        open
          ? { text: t("people.close.reopened", { name: person.name }) }
          : {
              text: t("people.close.done", { name: person.name }),
              action: { label: t("people.close.undo"), onPress: () => set.mutate(true) },
            },
      ),
    failed: (code) =>
      t(
        code === "LAST_OWNER"
          ? "people.role.last"
          : code === "OWN_ACCOUNT"
            ? "people.close.own"
            : "people.close.failed",
      ),
  });
  return { busy: set.isPending, set: (open: boolean) => set.mutate(open) };
}

/** Makes a person an owner, or takes that away; the last owner stays one. */
export function useOwnerSwitch(person: CompanyPerson) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const set = useMutation({
    mutationFn: (next: boolean) => client.transfer.setOwner({ userId: person.id, owner: next }),
    onSuccess: async (_, next) => {
      tell({ text: t(next ? "people.role.made" : "people.role.removed", { name: person.name }) });
      // Whoever stepped down is a member from now on; every screen rereads what it may do.
      void queryClient.invalidateQueries();
      // Pending until the list is read, so the switch does not jump back to the role before.
      const key = orpc.people.list.key();
      await queryClient.invalidateQueries({ queryKey: key }, { cancelRefetch: false });
    },
    onError: (error) =>
      tell({
        tone: "error",
        text: t(
          error instanceof ORPCError && error.code === "LAST_OWNER"
            ? "people.role.last"
            : "people.role.failed",
        ),
      }),
  });
  return {
    checked: set.isPending ? set.variables : person.superadmin,
    busy: set.isPending,
    set: (next: boolean) => {
      if (!set.isPending && next !== person.superadmin) set.mutate(next);
    },
  };
}
