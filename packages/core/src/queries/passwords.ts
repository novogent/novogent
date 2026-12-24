import {
  type BotKey,
  type NewPassword,
  newKeyNameSchema,
  type PasswordFailure,
  type PasswordItem,
} from "@novogent/api/schemas/passwords";
import { joinList, useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  cardDigits,
  cardLabel,
  isCardNumber,
  isSite,
  passwordsTileNote,
  siteName,
} from "../connections/index.ts";
import { errorCode } from "../voice/problems.ts";
import { useApi } from "./api.ts";
import { useSayBot } from "./bot-name.ts";

/** The Bot page's Passwords tile: how many logins, cards and addresses the Bot has. */
export function usePasswordsNote(botId: string): { label: string; note?: string } {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const summary = useQuery({
    ...orpc.passwords.summary.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const label = t("passwords.tile.label");
  if (summary.isError) return { label, note: t("passwords.tile.error") };
  if (!summary.data) return { label };
  const note = passwordsTileNote(summary.data);
  return note.key === "passwords.tile.saved"
    ? { label, note: t(note.key, { count: note.count }) }
    : { label, note: t(note.key) };
}

/**
 * A Bot's saved logins, cards and addresses and every change to them. No value ever comes back:
 * the server gives only names and what each opens. `onSaved` runs once a new one is kept.
 */
export function useBotPasswords({
  botId,
  name,
  others,
  onSaved,
}: {
  botId: string;
  name: string;
  others: readonly { id: string; name: string }[];
  onSaved: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const overview = useQuery({
    ...orpc.passwords.overview.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: orpc.passwords.overview.key() }),
      queryClient.invalidateQueries({ queryKey: orpc.passwords.summary.key() }),
    ]);
  const [failure, setFailure] = useState<PasswordFailure | null>(null);
  const [busySource, setBusySource] = useState<string | null>(null);
  const sayBot = useSayBot();
  const names = (ids: string[]) =>
    new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(
      ids.map((id) =>
        id === botId ? name : sayBot(others.find((bot) => bot.id === id)?.name, id),
      ),
    );

  const save = useMutation(
    orpc.passwords.add.mutationOptions({
      onMutate: () => setFailure(null),
      onSuccess: (result) => {
        void refresh();
        if (result.saved.length === 0) {
          setFailure(result.failed[0]?.reason ?? "failed");
          return;
        }
        onSaved();
        tell({
          text:
            result.failed.length === 0
              ? t("passwords.form.saved", { names: names(result.saved) })
              : t("passwords.form.partlySaved", {
                  saved: names(result.saved),
                  failed: names(result.failed.map((entry) => entry.botId)),
                }),
        });
      },
      onError: () => setFailure("failed"),
    }),
  );
  const removeFailed = () => tell({ tone: "error", text: t("passwords.removeFailed") });
  const remove = useMutation(
    orpc.passwords.remove.mutationOptions({
      onSuccess: (result, input) => {
        void refresh();
        const items = overview.data?.available ? overview.data.items : [];
        const label = items.find((item) => item.id === input.id)?.label ?? "";
        if (result.ok || result.reason === "not_found")
          tell({ text: t("passwords.removed", { label }) });
        else removeFailed();
      },
      onError: removeFailed,
    }),
  );
  const changeSource = async (source: string, run: () => Promise<{ ok: boolean }>) => {
    const failed = () => tell({ tone: "error", text: t("passwords.failure.failed") });
    setBusySource(source);
    try {
      if (!(await run()).ok) failed();
    } catch {
      failed();
    }
    setBusySource(null);
    void refresh();
  };
  return {
    overview,
    failure: failure ? t(`passwords.failure.${failure}`) : null,
    clearFailure: () => setFailure(null),
    saving: save.isPending,
    save: (item: NewPassword, alsoFor: string[]) => save.mutate({ botId, alsoFor, item }),
    /** The item being removed. */
    removing: remove.isPending ? remove.variables.id : null,
    remove: (item: PasswordItem) => remove.mutate({ botId, id: item.id }),
    /** The password manager being changed. */
    busySource,
    enableSource: (source: string, enabled: boolean) =>
      void changeSource(source, () => client.passwords.setSource({ botId, source, enabled })),
    lockSource: (source: string) =>
      void changeSource(source, () => client.passwords.lock({ botId, source })),
    unlockSource: async (source: string, password: string): Promise<PasswordFailure | null> => {
      setBusySource(source);
      let problem: PasswordFailure | null;
      try {
        const result = await client.passwords.unlock({ botId, source, password });
        problem = result.ok ? null : result.reason;
      } catch {
        problem = "failed";
      }
      setBusySource(null);
      void refresh();
      return problem;
    },
  };
}

/** A Bot's saved items by kind, and those of each password manager under its own name. */
export function usePasswordGroups(items: PasswordItem[], sourceNames: Record<string, string>) {
  const { t } = useTranslation();
  const own = items.filter((item) => item.source === "own");
  const external = new Map<string, PasswordItem[]>();
  for (const item of items) {
    if (item.source !== "own")
      external.set(item.source, [...(external.get(item.source) ?? []), item]);
  }
  return {
    own: [
      { id: "login", title: t("passwords.logins"), items: own.filter((i) => i.kind === "login") },
      { id: "card", title: t("passwords.cards"), items: own.filter((i) => i.kind === "card") },
      {
        id: "address",
        title: t("passwords.addresses"),
        items: own.filter((i) => i.kind === "address"),
      },
    ].filter((group) => group.items.length > 0),
    external: [...external].map(([source, list]) => ({
      id: source,
      title: t("passwords.fromSource", { source: sourceNames[source] ?? source }),
      items: list,
    })),
  };
}

/** What a saved item opens, in one line. */
export function usePasswordDetails(item: PasswordItem): string {
  const { t } = useTranslation();
  return [siteName(item.site), item.identifier, item.hasCode ? t("passwords.withCode") : null]
    .filter(Boolean)
    .join(" · ");
}

export type PasswordKind = NewPassword["kind"];
export type IdentifierType = Extract<NewPassword, { kind: "login" }>["identifierType"];

const EMPTY = {
  label: "",
  site: "",
  identifierType: "email" as IdentifierType,
  identifier: "",
  password: "",
  codeKey: "",
  number: "",
  expMonth: "",
  expYear: "",
  cvc: "",
  holder: "",
  postalCode: "",
  line1: "",
  line2: "",
  city: "",
  region: "",
  country: "",
};
type Values = typeof EMPTY;

const isCvc = (cvc: string) => /^\d{3,4}$/.test(cvc);

/** The item the values make, or null while something needed is missing or wrong. */
function itemOf(kind: PasswordKind, v: Values, cardFallback: string): NewPassword | null {
  if (!isSite(v.site)) return null;
  const site = v.site.trim();
  const label = v.label.trim();
  if (kind === "login") {
    if (!v.identifier.trim() || !v.password) return null;
    return {
      kind,
      label: label || siteName(site) || site,
      site,
      identifierType: v.identifierType,
      identifier: v.identifier.trim(),
      password: v.password,
      ...(v.codeKey.trim() ? { codeKey: v.codeKey.trim() } : {}),
    };
  }
  if (kind === "card") {
    const number = cardDigits(v.number);
    if (!isCardNumber(number) || !v.expMonth || !v.expYear || !isCvc(v.cvc)) return null;
    return {
      kind,
      label: label || cardLabel(number, cardFallback),
      site,
      number,
      expMonth: v.expMonth,
      expYear: v.expYear,
      cvc: v.cvc,
      ...(v.holder.trim() ? { name: v.holder.trim() } : {}),
      ...(v.postalCode.trim() ? { postalCode: v.postalCode.trim() } : {}),
    };
  }
  if (!v.line1.trim() || !v.city.trim() || !v.postalCode.trim() || !v.country.trim()) return null;
  return {
    kind,
    label: label || v.line1.trim(),
    site,
    line1: v.line1.trim(),
    ...(v.line2.trim() ? { line2: v.line2.trim() } : {}),
    city: v.city.trim(),
    ...(v.region.trim() ? { region: v.region.trim() } : {}),
    postalCode: v.postalCode.trim(),
    country: v.country.trim(),
  };
}

/** A new login, card or address as a form fills it in; problems show after the first try to save. */
export function useSavedPasswordForm(onSave: (item: NewPassword, alsoFor: string[]) => void) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<PasswordKind>("login");
  const [tried, setTried] = useState(false);
  const [alsoFor, setAlsoFor] = useState<string[]>([]);
  const [values, setValues] = useState<Values>(EMPTY);
  const when = (wrong: boolean, text: string) => (tried && wrong ? text : null);
  const required = t("passwords.form.required");
  return {
    kind,
    setKind: (next: PasswordKind) => {
      setKind(next);
      setTried(false);
    },
    values,
    set: <K extends keyof Values>(key: K, value: Values[K]) =>
      setValues((all) => ({ ...all, [key]: value })),
    /** The problem of a field that has to be filled. */
    need: (key: Exclude<keyof Values, "identifierType">) => when(!values[key].trim(), required),
    siteProblem: when(!isSite(values.site), t("passwords.form.invalidSite")),
    numberProblem: when(
      !isCardNumber(cardDigits(values.number)),
      t("passwords.form.invalidNumber"),
    ),
    passwordProblem: when(!values.password, required),
    cvcProblem: when(!isCvc(values.cvc), required),
    alsoFor,
    toggleBot: (id: string) =>
      setAlsoFor((all) => (all.includes(id) ? all.filter((each) => each !== id) : [...all, id])),
    submit: () => {
      setTried(true);
      const item = itemOf(kind, values, t("passwords.form.cardFallback"));
      if (item) onSave(item, alsoFor);
    },
  };
}

/** The keys a Bot holds, from Hermes's credential store: what each one opens and never its value. */
export function useBotKeys(botId: string) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const keys = useQuery({
    ...orpc.passwords.keys.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  });
  const titleOf = (key: BotKey): string =>
    key.connection
      ? t("passwords.keys.forConnection", { connection: key.connection })
      : key.provider
        ? t("passwords.keys.forService", { service: key.provider })
        : key.name;
  const named = (name: string) => {
    const found = keys.data?.find((each) => each.name === name);
    return found ? titleOf(found) : name;
  };
  const answered = (done: "passwords.keys.replaced" | "passwords.keys.removed") => ({
    onSuccess: (_result: unknown, input: { name: string }) => {
      void queryClient.invalidateQueries({ queryKey: orpc.passwords.keys.key() });
      tell({ text: t(done, { what: named(input.name) }) });
    },
    onError: () => tell({ tone: "error", text: t("passwords.keys.failed") }),
  });
  const replace = useMutation(
    orpc.passwords.replaceKey.mutationOptions(answered("passwords.keys.replaced")),
  );
  const remove = useMutation(
    orpc.passwords.removeKey.mutationOptions(answered("passwords.keys.removed")),
  );
  return {
    keys,
    titleOf,
    details: (key: BotKey): string =>
      [
        titleOf(key) === key.name ? null : key.name,
        t("passwords.keys.saved"),
        key.commands ? t("passwords.keys.readable") : null,
      ]
        .filter(Boolean)
        .join(" · "),
    busy: (key: BotKey) =>
      (replace.isPending && replace.variables.name === key.name) ||
      (remove.isPending && remove.variables.name === key.name),
    /** Whether the new value was kept. */
    replace: (key: BotKey, value: string): Promise<boolean> =>
      replace.mutateAsync({ botId, name: key.name, value }).then(
        () => true,
        () => false,
      ),
    remove: (key: BotKey) => remove.mutate({ botId, name: key.name }),
  };
}

/** A key under a name the person chooses; the Bot's commands and scripts read it by that name. */
export function useAddKey(botId: string) {
  const { t, i18n } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [value, setValue] = useState("");
  const [everyBot, setEveryBot] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const close = () => {
    setOpen(false);
    setKeyName("");
    setValue("");
    setEveryBot(false);
    setProblem(null);
  };
  const add = useMutation(
    orpc.passwords.addKey.mutationOptions({
      onSuccess: (result, input) => {
        void queryClient.invalidateQueries({ queryKey: orpc.passwords.keys.key() });
        tell({
          text: result.failed.length
            ? t("passwords.keys.addedSome", {
                what: input.name,
                bots: joinList(result.failed, i18n.language),
              })
            : t("passwords.keys.added", { what: input.name }),
        });
        close();
      },
      onError: (error) => {
        const code = errorCode(error);
        if (code === "KEY_NAME_TAKEN") setProblem(t("passwords.keys.nameTaken"));
        else if (code === "KEY_NAME_REFUSED") setProblem(t("passwords.keys.nameRefused"));
        else tell({ tone: "error", text: t("passwords.keys.failed") });
      },
    }),
  );
  const ready =
    newKeyNameSchema.safeParse(keyName).success && value.trim().length > 0 && !add.isPending;
  return {
    open,
    show: () => setOpen(true),
    close,
    keyName,
    setKeyName: (next: string) => {
      setProblem(null);
      setKeyName(next.toUpperCase().replace(/[^A-Z0-9_]/g, "_"));
    },
    problem,
    value,
    setValue,
    everyBot,
    setEveryBot,
    ready,
    save: () => {
      if (ready) add.mutate({ botId, name: keyName, value, everyBot });
    },
  };
}
