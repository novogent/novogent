import type { Invitation, InvitedBot } from "@novogent/api/schemas/access";
import type { BotRights } from "@novogent/api/schemas/company";
import { joinList, useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { dateFormat, type RosterRow } from "../index.ts";
import { useApi } from "./api.ts";
import { errorKey } from "./error-key.ts";

/** A refusal the server meant (signed out, not the superadmin) is final; only failures retry. */
const retryTransient = (count: number, error: Error) =>
  !(error instanceof ORPCError && error.status < 500) && count < 3;

/**
 * The invitations of the workspace, making one and taking one back. `created` is the new link's
 * token, which the server shows once and keeps only as a hash: it stays on the open page alone.
 */
export function useInvitations() {
  const { orpc } = useApi();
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
      // The answer holds the token, so it does not outlive the page in the mutation cache.
      gcTime: 0,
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
  return {
    list,
    forbidden: list.error instanceof ORPCError && list.error.code === "FORBIDDEN",
    created,
    failure,
    creating: create.isPending,
    create: (input: InvitationInput) => create.mutate(input),
    revoking: (id: string) => revoke.isPending && revoke.variables.id === id,
    revoke: (id: string) => revoke.mutate({ id }),
  };
}

export interface InvitationInput {
  label?: string | undefined;
  bots: InvitedBot[];
  primaryBot: string | null;
}

/** The choice "the person picks": no Bot has an empty ID. */
const THEY_CHOOSE = "";

/**
 * An invitation being filled in: whom it is for, what it gives and the Bot they meet first. Nobody
 * gives more than they have, so only the Bots and rights of the person who fills it in are offered.
 */
export function useInvitationForm(all: readonly RosterRow[]) {
  const rows = all.filter(({ can }) => Object.values(can).some(Boolean));
  const { t } = useTranslation();
  const [label, setLabel] = useState("");
  const [given, setGiven] = useState<Record<string, BotRights>>({});
  const [first, setFirst] = useState(THEY_CHOOSE);
  const open = rows.filter(({ id }) => given[id]?.message);
  const primary = open.some(({ id }) => id === first) ? first : THEY_CHOOSE;
  return {
    rows,
    label,
    setLabel,
    /** Whom the switches name while the invitation has no name yet. */
    person: label.trim() || t("invitations.newPerson"),
    given,
    give: (id: string, rights: BotRights) => setGiven((all) => ({ ...all, [id]: rights })),
    /** The choice of the first Bot, offered once more than one is open to them. */
    first:
      open.length > 1
        ? {
            value: primary,
            options: [
              { value: THEY_CHOOSE, label: t("invitations.theyChoose") },
              ...open.map(({ id, bot }) => ({ value: id, label: bot.name })),
            ],
            set: setFirst,
          }
        : null,
    input: (): InvitationInput => ({
      label: label.trim() || undefined,
      bots: rows.flatMap(({ id }) => {
        const rights = given[id];
        return rights && Object.values(rights).some(Boolean) ? [{ botId: id, rights }] : [];
      }),
      primaryBot: primary || null,
    }),
  };
}

/** The address an invited person opens, on the workspace's own origin. */
export function invitationLink(origin: string, token: string): string {
  const url = new URL("/login", origin);
  url.searchParams.set("invite", token);
  return url.toString();
}

/** A short date and time as the reader's language writes it; invitations live for days, not years. */
export function useInvitationTime(): (date: Date) => string {
  const { i18n } = useTranslation();
  const format = dateFormat(i18n.language, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return (date) => format.format(date);
}

/** What an invitation's row says: where it stands, the Bots it gives and when it was made. */
export function useInvitationWords(rows: readonly { id: string; bot: { name: string } }[]) {
  const { t, i18n } = useTranslation();
  const time = useInvitationTime();
  const statusOf = (invitation: Invitation): string => {
    switch (invitation.status) {
      case "pending":
        return t("invitations.pending", { time: time(invitation.expiresAt) });
      case "used":
        return invitation.usedBy
          ? t("invitations.used", { name: invitation.usedBy.name })
          : t("invitations.usedUnknown");
      case "expired":
        return t("invitations.expired");
      case "revoked":
        return t("invitations.revoked");
    }
  };
  return (invitation: Invitation) => {
    const names = invitation.bots.flatMap(
      ({ botId }) => rows.find(({ id }) => id === botId)?.bot.name ?? [],
    );
    return {
      title: invitation.label ?? t("invitations.untitled"),
      status: statusOf(invitation),
      gives:
        names.length > 0 ? t("invitations.gives", { names: joinList(names, i18n.language) }) : null,
      created: t("invitations.created", { time: time(invitation.createdAt) }),
    };
  };
}
