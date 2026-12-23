import type {
  ChannelRules as Rules,
  ChannelRulesInput,
  StrangerRule,
} from "@novogent/api/schemas/messaging";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { client, orpc } from "@/utils/orpc";

import { channelIssue } from "./parts";

const STRANGERS: readonly StrangerRule[] = ["pair", "decline", "ignore"];

const idsIn = (typed: string): string[] => [...new Set(typed.split(/[\s,]+/).filter(Boolean))];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** One rule: its name, the control and a line on what it does. */
function Rule({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-subhead font-medium text-ink">{title}</p>
      {children}
      {note ? <p className="text-footnote text-pretty text-ink-2">{note}</p> : null}
    </div>
  );
}

/**
 * When a Bot answers on a platform: in its channels, for whom they are one conversation, and what a
 * stranger hears. Only what the platform has is drawn; what the owner changed is saved together,
 * and the receipt takes it back.
 */
export function ChannelRules({
  botId,
  name,
  platform,
  rules,
}: {
  botId: string;
  name: string;
  /** Hermes's id for the platform. */
  platform: string;
  rules: Rules | undefined;
}) {
  if (!rules || Object.keys(rules).length === 0) return null;
  // The form starts over whenever the saved rules change under it.
  return (
    <RulesForm
      key={JSON.stringify(rules)}
      botId={botId}
      name={name}
      platform={platform}
      rules={rules}
    />
  );
}

function RulesForm({
  botId,
  name,
  platform,
  rules,
}: {
  botId: string;
  name: string;
  platform: string;
  rules: Rules;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const title = useId();
  const [mention, setMention] = useState(rules.mention);
  const [free, setFree] = useState(rules.free?.join(", ") ?? "");
  const [allowed, setAllowed] = useState(rules.allowed?.join(", ") ?? "");
  const [together, setTogether] = useState(rules.together);
  const [strangers, setStrangers] = useState(rules.strangers);

  // A list set by hand is shown empty, so only what is typed there replaces it.
  const listChange = (typed: string, saved: string[] | null | undefined) => {
    const ids = idsIn(typed);
    return saved === undefined || (saved === null ? ids.length === 0 : same(ids, saved))
      ? undefined
      : ids;
  };
  const freeIds = listChange(free, rules.free);
  const allowedIds = listChange(allowed, rules.allowed);
  const change: ChannelRulesInput = {
    ...(mention == null || mention === rules.mention ? {} : { mention }),
    ...(freeIds ? { free: freeIds } : {}),
    ...(allowedIds ? { allowed: allowedIds } : {}),
    ...(together === rules.together ? {} : { together }),
    ...(strangers === rules.strangers ? {} : { strangers }),
  };
  const dirty = Object.keys(change).length > 0;
  const restarts = change.together !== undefined || change.strangers !== undefined;
  /** What the change replaced, without what was never shown. */
  const before = Object.fromEntries(
    Object.entries(rules).filter(([rule, value]) => rule in change && value !== null),
  ) as ChannelRulesInput;

  const save = useMutation({
    mutationFn: async (next: ChannelRulesInput) => {
      const result = await client.messaging.savePlatform({ botId, platform, rules: next });
      if (!result.ok) throw new Error("refused");
      await queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
    },
  });
  const undo = async () => {
    try {
      const result = await client.messaging.savePlatform({ botId, platform, rules: before });
      if (!result.ok) throw new Error("refused");
      toast(t("messaging.rules.undone"));
    } catch (error) {
      toast.error(t(channelIssue(error, true) ?? "messaging.platform.failed"));
    }
    await queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
  };
  const byHand = (value: unknown, note?: ReactNode) =>
    value === null ? t("messaging.rules.byHand") : note;
  const list = (
    id: "free" | "allowed",
    value: string,
    onChange: (value: string) => void,
    hint: ReactNode,
  ) => (
    <Field label={t(`messaging.rules.${id}`)} hint={byHand(rules[id], hint)}>
      {({ id: field, describedBy }) => (
        <Input
          id={field}
          data-rule={id}
          value={value}
          maxLength={8000}
          dir="ltr"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
          aria-describedby={describedBy}
        />
      )}
    </Field>
  );
  const choice = <T extends string>(value: T, label: string) => ({ value, label, name: label });

  return (
    <form
      id="channel-rules"
      aria-labelledby={title}
      className="mt-8 w-full space-y-3 text-start"
      onSubmit={(event) => {
        event.preventDefault();
        if (!dirty || save.isPending) return;
        save.mutate(change, {
          onSuccess: () =>
            toast(t("messaging.rules.saved"), {
              action:
                Object.keys(before).length > 0
                  ? { label: t("messaging.rules.undo"), onClick: () => void undo() }
                  : undefined,
            }),
        });
      }}
    >
      <h3 id={title} className="px-4 text-footnote font-semibold text-ink-2">
        {t("messaging.rules.title", { name })}
      </h3>
      <div className="card space-y-6 p-4">
        {rules.mention !== undefined ? (
          <Rule
            title={t("messaging.rules.mention")}
            note={byHand(
              mention,
              platform === "telegram" && mention === false
                ? t("messaging.rules.telegramPrivacy", { name })
                : null,
            )}
          >
            <Segmented
              legend={t("messaging.rules.mention")}
              value={mention === null ? "" : mention ? "mentioned" : "always"}
              options={[
                choice("always", t("messaging.rules.always")),
                choice("mentioned", t("messaging.rules.mentioned")),
              ]}
              onChange={(value) => setMention(value === "mentioned")}
            />
          </Rule>
        ) : null}
        {rules.free !== undefined && mention !== false
          ? list("free", free, setFree, t("messaging.rules.freeNote", { name }))
          : null}
        {rules.allowed !== undefined
          ? list(
              "allowed",
              allowed,
              setAllowed,
              <>
                {t("messaging.rules.allowedNote", { name })}
                {platform === "discord" ? ` ${t("messaging.rules.discordOpen", { name })}` : null}
              </>,
            )
          : null}
        {together !== undefined ? (
          <Rule title={t("messaging.rules.together")} note={t("messaging.rules.togetherNote")}>
            <Segmented
              legend={t("messaging.rules.together")}
              value={together ? "shared" : "own"}
              options={[
                choice("own", t("messaging.rules.own")),
                choice("shared", t("messaging.rules.shared")),
              ]}
              onChange={(value) => setTogether(value === "shared")}
            />
          </Rule>
        ) : null}
        {strangers !== undefined ? (
          <Rule
            title={t("messaging.rules.strangers")}
            note={
              <>
                {t(`messaging.rules.strangerNote.${strangers}`, { name })}{" "}
                {t("messaging.rules.strangersNote")}
              </>
            }
          >
            <Segmented
              legend={t("messaging.rules.strangers")}
              value={strangers}
              options={STRANGERS.map((value) =>
                choice(value, t(`messaging.rules.stranger.${value}`)),
              )}
              onChange={setStrangers}
            />
          </Rule>
        ) : null}
      </div>
      {restarts ? (
        <p role="status" className="px-4 text-footnote text-pretty text-ink-2">
          {t("messaging.rules.restarts")}
        </p>
      ) : null}
      {save.isError ? (
        <p role="alert" className="px-4 text-footnote text-pretty text-danger">
          {t(channelIssue(save.error, true) ?? "messaging.platform.failed")}
        </p>
      ) : null}
      <Button type="submit" size="lg" busy={save.isPending} disabled={!dirty || save.isPending}>
        {save.isPending ? t("messaging.platform.saving") : t("messaging.platform.save")}
      </Button>
    </form>
  );
}
