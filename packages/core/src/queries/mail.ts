import type { AppRouterClient } from "@novogent/api/routers/index";
import {
  linkRefusalSchema,
  MAIL_MB,
  mailAddressSchema,
  mailRefusalSchema,
  MAILS_AN_HOUR,
  type KeptMail,
  type MailNotice,
} from "@novogent/api/schemas/mail";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { mailServers } from "../connections/mail-address.ts";
import { useApi } from "./api.ts";
import { useWhen } from "./board.ts";
import { errorCodeOf } from "./error-key.ts";

const NONE: MailNotice[] = [];

interface Read<T> {
  safeParse(value: unknown): { success: true; data: T } | { success: false };
}

/** The reason a refusal names, or null for any other failure. */
function reasonIn<T>(schema: Read<T>, error: unknown): T | null {
  const reason = schema.safeParse(error instanceof ORPCError ? error.data?.reason : undefined);
  return reason.success ? reason.data : null;
}

/** Why a link did not go, in the person's language. */
function useLinkProblem() {
  const { t } = useTranslation();
  return useCallback(
    (error: unknown) => t(`mail.link.${reasonIn(linkRefusalSchema, error) ?? "failed"}`),
    [t],
  );
}

function useRefresh() {
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.invalidateQueries({ queryKey: orpc.mail.key() }),
    [orpc, queryClient],
  );
}

/** A Bot's mail address, and what goes wrong with its mailbox in the person's words. */
export function useBotMail(botId: string) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const { stamp } = useWhen();
  const query = useQuery({
    ...orpc.mail.address.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const held = query.data;
  return {
    query,
    trouble: held?.trouble ? t(`mail.trouble.${held.trouble}`) : null,
    looked: held?.lookedAt
      ? t("mail.address.looked", { when: stamp(held.lookedAt) })
      : t("mail.address.soon"),
  };
}

export interface MailSetUp {
  mailbox: string;
  password: string;
  imap: string;
  smtp: string;
  /** Empty when people write to the mailbox itself. */
  address: string;
}

/** What of a mailbox's form still keeps it from being sent. */
export function mailSetUpGaps({ mailbox, password, imap, smtp, address }: MailSetUp) {
  const known = mailServers(mailbox);
  return {
    /** Whether the service names its servers itself, so nobody has to type them. */
    known: known !== null,
    mailbox: !mailAddressSchema.safeParse(mailbox).success,
    address: address.trim() !== "" && !mailAddressSchema.safeParse(address).success,
    incomplete: !password || (!known && (!imap.trim() || !smtp.trim())),
  };
}

/** Gives a Bot the address of a mailbox, or takes it away. */
export function useMailSetUp(botId: string, name: string, onDone: () => void) {
  const { t } = useTranslation();
  const { client, tell } = useApi();
  const refresh = useRefresh();
  const setUp = useMutation({
    mutationFn: ({ mailbox, password, imap, smtp, address }: MailSetUp) =>
      client.mail.setUp({
        botId,
        mailbox,
        password,
        ...(mailServers(mailbox) ?? { imap, smtp }),
        ...(address.trim() ? { address } : {}),
      }),
    onSuccess: () => {
      tell({ text: t("mail.setUp.done", { name }) });
      onDone();
    },
    onSettled: refresh,
    // The mailbox's password stands in the variables.
    gcTime: 0,
  });
  const refusal = setUp.error && reasonIn(mailRefusalSchema, setUp.error);
  return {
    setUp,
    problem: setUp.error ? t(refusal ? `mail.refused.${refusal}` : "mail.setUp.failed") : null,
    turnOff: async () => {
      await client.mail.turnOff({ botId });
      tell({ text: t("mail.turnOff.done") });
      await refresh();
    },
  };
}

/** Mail to a Bot that started nothing, for an owner, with what they can do about it. */
export function useOtherMail(botId: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const { stamp } = useWhen();
  const refresh = useRefresh();
  const linkProblem = useLinkProblem();
  const list = useQuery({
    ...orpc.mail.others.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const remove = useMutation({
    mutationFn: (id: string) => client.mail.deleteOther({ botId, id }),
    onSuccess: ({ moved }) =>
      tell({ text: t(moved ? "mail.others.deleted" : "mail.others.onlyHere") }),
    onError: () => tell({ tone: "error", text: t("mail.others.deleteFailed") }),
    onSettled: refresh,
  });
  const add = useMutation({
    mutationFn: ({ mail, userId }: { mail: KeptMail; userId: string }) =>
      client.mail.addSender({ botId, id: mail.id, userId }),
    onSuccess: (_, { mail }) => tell({ text: t("mail.others.sent", { address: mail.from }) }),
    onSettled: refresh,
  });
  return {
    list,
    remove,
    add,
    addProblem: add.error ? linkProblem(add.error) : null,
    words: (mail: KeptMail) => ({
      subject: mail.subject || t("mail.others.noSubject"),
      from: mail.name ? `${mail.name} · ${mail.from}` : mail.from,
      why: `${t(`mail.others.reason.${mail.reason}`, { size: MAIL_MB, count: MAILS_AN_HOUR })} · ${stamp(mail.at)}`,
    }),
  };
}

/** The addresses the person writes to Bots from, and the link that confirms one. */
export function useMyMail() {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const refresh = useRefresh();
  const linkProblem = useLinkProblem();
  const list = useQuery({ ...orpc.mail.mine.queryOptions(), meta: { ownErrorState: true } });
  const add = useMutation({
    mutationFn: (address: string) => client.mail.addMine({ address }),
    onSuccess: (_, address) => tell({ text: t("mail.my.sent", { address: address.trim() }) }),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (address: string) => client.mail.removeMine({ address }),
    onSuccess: (_, address) => tell({ text: t("mail.my.removed", { address }) }),
    onError: () => tell({ tone: "error", text: t("mail.my.removeFailed") }),
    onSettled: refresh,
  });
  const confirm = useMutation({
    mutationFn: (key: string) => client.mail.confirm({ key }),
    onSuccess: ({ address }) => tell({ text: t("mail.my.done", { address }) }),
    onSettled: refresh,
  });
  const refused = reasonIn(linkRefusalSchema, confirm.error);
  // A key cut short on its way out of a mail program is no link either.
  const gone = ["LINK_EXPIRED", "BAD_REQUEST"].includes(errorCodeOf(confirm.error) ?? "");
  return {
    list,
    add,
    addProblem: add.error ? linkProblem(add.error) : null,
    isAddress: (text: string) => mailAddressSchema.safeParse(text).success,
    remove,
    confirm,
    confirmProblem: confirm.error
      ? t(refused ? `mail.link.${refused}` : gone ? "mail.my.expired" : "mail.my.confirmFailed")
      : null,
  };
}

/** Mail in the person's name that started nothing or whose answer did not go. */
export function useMailNotices(): MailNotice[] {
  const { orpc } = useApi();
  const notices = useQuery({ ...orpc.mail.notices.queryOptions(), meta: { ownErrorState: true } });
  return notices.data ?? NONE;
}

/** One of these in words, and putting it away. */
export function useMailNotice({ id, what, subject, address, at }: MailNotice, name: string) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const { stamp } = useWhen();
  const limits = { name, size: MAIL_MB, count: MAILS_AN_HOUR };
  const see = useMutation({
    mutationFn: () => client.mail.seeNotice({ id }),
    onSuccess: () =>
      queryClient.setQueryData<Awaited<ReturnType<AppRouterClient["mail"]["notices"]>>>(
        orpc.mail.notices.queryKey(),
        (all) => all?.filter((each) => each.id !== id),
      ),
    onError: () => tell({ tone: "error", text: t("mail.notice.seenFailed") }),
  });
  return {
    title: t(`mail.notice.title.${what}`, limits),
    body: t(`mail.notice.body.${what}`, limits),
    line: t("mail.notice.line", {
      subject: subject || t("mail.others.noSubject"),
      address,
      when: stamp(at),
    }),
    see,
  };
}
