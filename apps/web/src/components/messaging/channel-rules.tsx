import type { ChannelRules as Rules, StrangerRule } from "@novogent/api/schemas/messaging";
import { useChannelRules } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { useId, type ReactNode } from "react";

const STRANGERS: readonly StrangerRule[] = ["pair", "decline", "ignore"];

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
  const title = useId();
  const form = useChannelRules({ botId, platform, rules });
  const { mention, setMention, free, setFree, allowed, setAllowed } = form;
  const { together, setTogether, strangers, setStrangers } = form;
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
        form.save();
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
      {form.restarts ? (
        <p role="status" className="px-4 text-footnote text-pretty text-ink-2">
          {t("messaging.rules.restarts")}
        </p>
      ) : null}
      {form.problem ? (
        <p role="alert" className="px-4 text-footnote text-pretty text-danger">
          {form.problem}
        </p>
      ) : null}
      <Button type="submit" size="lg" busy={form.saving} disabled={!form.dirty || form.saving}>
        {form.saving ? t("messaging.platform.saving") : t("messaging.platform.save")}
      </Button>
    </form>
  );
}
