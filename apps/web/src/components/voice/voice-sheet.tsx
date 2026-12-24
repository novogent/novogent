import type { VoiceChoice, VoiceOption } from "@novogent/api/schemas/voice";
import { useVoiceChoices } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Spinner } from "@novogent/ui/components/spinner";
import { Switch } from "@novogent/ui/components/switch";
import { Check, Eye, EyeOff } from "lucide-react";
import { useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";

import { CallModes } from "./call-modes";
import { webVoice } from "./platform";

/**
 * Which voice the Bots hear and speak with: Hermes's own, or a service's API with the person's key.
 * A tap saves (there is no Done) and a voice that can speak says hello, which is the test that it
 * works. The sheet always reads and previews the named Bot, even when saving for every Bot.
 */
export function VoiceSheet({
  open,
  onOpenChange,
  botId,
  name,
  hue,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  botId: string;
  name: string;
  hue?: number;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("voice.title")}
      description={<span className="break-words">{t("voice.sheet.description", { name })}</span>}
      {...(hue === undefined ? {} : { hue })}
    >
      <VoiceChoices key={botId} botId={botId} name={name} />
    </Sheet>
  );
}

function VoiceChoices({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const choices = useVoiceChoices({ botId, name, platform: webVoice });
  const { status, owner, saving, everyBot, keyFor } = choices;

  if (status.isPending) return <ListSkeleton label={t("common.loading")} rows={3} />;
  if (status.isError)
    return (
      <LoadError
        message={t("voice.sheet.loadError")}
        retry={t("common.retry")}
        onRetry={() => void status.refetch()}
      />
    );
  const voice = status.data;

  return (
    <div className="space-y-3 pb-1">
      {owner ? (
        <ListGroup>
          <Row
            title={t("voice.sheet.everyBot")}
            subtitle={
              <span id="voice-scope" className="break-words">
                {t(everyBot ? "voice.sheet.all" : "voice.sheet.only", { name })}
              </span>
            }
            trailing={
              <Switch
                id="voice-every-bot"
                describedBy="voice-scope"
                label={t("voice.sheet.everyBot")}
                checked={everyBot}
                disabled={saving}
                onCheckedChange={choices.setEveryBot}
              />
            }
            wrap
          />
        </ListGroup>
      ) : null}
      <ul className="card overflow-hidden">
        {voice.options.map((option) => {
          const inUse = voice.inUse === option.id;
          return (
            <li key={option.id} className="not-first:separator-t" data-voice-option={option.id}>
              <button
                type="button"
                onClick={() => choices.pick(option)}
                disabled={!owner || saving}
                aria-current={inUse || undefined}
                aria-expanded={
                  option.needs === "key" || keyFor === option.id ? keyFor === option.id : undefined
                }
                className="flex min-h-15 w-full items-center gap-3 px-4 py-2.5 text-start transition-colors select-none hover:bg-fill-2 focus-visible:-outline-offset-2 disabled:hover:bg-transparent"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-body">{t(`voice.sheet.options.${option.id}`)}</span>
                  <span className="block text-footnote text-pretty text-ink-2">
                    {option.needs === "setup"
                      ? voice.settingUp
                        ? t("voice.sheet.settingUpNote", { name })
                        : t("voice.sheet.needsSetupNote", { name })
                      : t(`voice.sheet.notes.${option.id}`)}
                  </span>
                </span>
                <Trailing option={option} inUse={inUse} busy={choices.busy(option)} owner={owner} />
              </button>
              {keyFor === option.id && owner ? (
                <KeyForm
                  choice={option.id}
                  name={name}
                  everyBot={everyBot}
                  pending={saving}
                  error={choices.keyProblem}
                  onKey={(key) => choices.giveKey(option.id, key)}
                />
              ) : null}
            </li>
          );
        })}
        {voice.inUse === "other" ? (
          <li className="flex min-h-15 items-center gap-3 px-4 py-2.5 hairline-t">
            <span className="min-w-0 flex-1">
              <span className="block text-body">{t("voice.sheet.other")}</span>
              <span className="block text-footnote text-ink-2">{t("voice.sheet.otherNote")}</span>
            </span>
            <Check aria-label={t("voice.sheet.inUse")} className="size-5 shrink-0 text-accent" />
          </li>
        ) : null}
      </ul>
      <p className="px-1 text-footnote text-pretty text-ink-2">
        {t("voice.sheet.details", {
          name,
          hearing: voice.hearing ?? t("voice.sheet.nothing"),
          speaking: voice.speaking ?? t("voice.sheet.nothing"),
        })}
        {!voice.hears ? ` · ${t("voice.sheet.cantHear")}` : ""}
        {!voice.speaks ? ` · ${t("voice.sheet.cantSpeak")}` : ""}
      </p>
      {choices.member ? (
        <p className="px-1 text-footnote text-pretty text-ink-2">{t("voice.sheet.member")}</p>
      ) : null}
      <CallModes
        botId={botId}
        name={name}
        everyBot={everyBot}
        disabled={!owner || saving}
        choose={choices.callMode}
      />
    </div>
  );
}

function Trailing({
  option,
  inUse,
  busy,
  owner,
}: {
  option: VoiceOption;
  inUse: boolean;
  busy: boolean;
  owner: boolean;
}) {
  const { t } = useTranslation();
  if (busy) return <Spinner className="size-5 text-ink-2" />;
  if (inUse)
    return <Check aria-label={t("voice.sheet.inUse")} className="size-5 shrink-0 text-accent" />;
  if (!owner) return null;
  if (option.needs === "key")
    return <span className="shrink-0 text-subhead text-accent">{t("voice.sheet.addKey")}</span>;
  if (option.needs === "setup")
    return <span className="shrink-0 text-subhead text-accent">{t("voice.sheet.setUp")}</span>;
  return null;
}

/** Changing the scope unmounts this form so a pasted key cannot follow the switch. */
function KeyForm({
  name,
  everyBot,
  choice,
  pending,
  error,
  onKey,
}: {
  name: string;
  everyBot: boolean;
  choice: VoiceChoice;
  pending: boolean;
  error: string | null;
  onKey: (key: string) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  const [reveal, setReveal] = useState(false);
  return (
    <form
      className="space-y-3 px-4 pt-1 pb-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!pending && value.trim()) onKey(value.trim());
      }}
    >
      <Field
        label={t("voice.sheet.keyLabel", { name: t(`voice.sheet.options.${choice}`) })}
        hint={t(everyBot ? "voice.sheet.keyPrivacyAll" : "voice.sheet.keyPrivacy", { name })}
        error={error}
      >
        {({ id, describedBy, invalid }) => (
          <div className="relative">
            <Input
              id={id}
              type={reveal ? "text" : "password"}
              value={value}
              disabled={pending}
              onChange={(event) => setValue(event.target.value)}
              placeholder={t("voice.sheet.keyPlaceholder")}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="bg-elevated pe-12 font-mono"
            />
            <IconButton
              onClick={() => setReveal((on) => !on)}
              label={reveal ? t("voice.sheet.hideKey") : t("voice.sheet.showKey")}
              size="md"
              className="absolute top-1/2 end-1 -translate-y-1/2"
            >
              {reveal ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            </IconButton>
          </div>
        )}
      </Field>
      <Button variant="primary" size="lg" type="submit" disabled={!value.trim()} busy={pending}>
        {pending
          ? t("voice.sheet.checking")
          : t(everyBot ? "voice.sheet.useKeyAll" : "voice.sheet.useKey")}
      </Button>
    </form>
  );
}
