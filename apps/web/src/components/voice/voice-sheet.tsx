import type { VoiceChoice, VoiceOption, VoiceStatus } from "@novogent/api/schemas/voice";
import { errorCode } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Spinner } from "@novogent/ui/components/spinner";
import { Switch } from "@novogent/ui/components/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Eye, EyeOff } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { ListGroup, Row } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { CallModes, useCallModeChoice } from "./call-modes";
import { clearLiveGrants } from "./live/voice-live-grant";
import { VoicePlayer } from "./voice-player";
import { VoiceWire } from "./voice-wire";

/** The voice a Bot uses, in a word or two, for a row's detail. */
export function useVoiceName(status: VoiceStatus | undefined): string | undefined {
  const { t } = useTranslation();
  if (!status) return undefined;
  return status.inUse === "other"
    ? t("voice.sheet.other")
    : t(`voice.sheet.options.${status.inUse}`);
}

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
  const queryClient = useQueryClient();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const status = useQuery({
    ...orpc.voice.status.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
    refetchInterval: (query) => (query.state.data?.settingUp ? 5_000 : false),
  });
  const [keyFor, setKeyFor] = useState<VoiceChoice | null>(null);
  const owner = access.data?.superadmin === true;
  const [everyBot, setEveryBot] = useState(false);
  const callMode = useCallModeChoice(name);
  // Made inside the tap, so a phone lets the hello play once the voice is saved.
  const hello = useRef<{ player: VoicePlayer; done: () => void } | null>(null);
  const prepareHello = () => {
    hello.current?.done();
    const wire = new VoiceWire(botId);
    const player = new VoicePlayer(wire, { playback: true });
    const done = () => {
      if (hello.current?.player === player) hello.current = null;
      player.close();
      wire.close();
    };
    player.onIdle = done;
    player.onProblem = done;
    hello.current = { player, done };
  };
  useLayoutEffect(() => () => hello.current?.done(), []);

  const refresh = (all: boolean) => {
    const target = all ? undefined : { input: { botId } };
    void queryClient.invalidateQueries({ queryKey: orpc.voice.status.key(target) });
    void queryClient.invalidateQueries({ queryKey: orpc.voice.live.status.key(target) });
  };
  const choose = useMutation(
    orpc.voice.choose.mutationOptions({
      gcTime: 0,
      onSuccess: ({ ok }, input) => {
        setKeyFor(null);
        if (input.key) clearLiveGrants();
        refresh(input.everyBot === true);
        if (!ok) {
          hello.current?.done();
          toast.error(
            !input.everyBot
              ? t("voice.sheet.failed")
              : input.key
                ? t("voice.sheet.partialKey")
                : t("voice.sheet.partial"),
          );
          return;
        }
        const voice = t(`voice.sheet.options.${input.choice}`);
        toast(t(input.everyBot ? "voice.sheet.savedAll" : "voice.sheet.saved", { name, voice }));
        hello.current?.player.say(t("voice.sheet.hello", { name }));
      },
      onError: (error, input) => {
        hello.current?.done();
        const code = errorCode(error);
        if (code === "KEY_NEEDED" || code === "KEY_REJECTED") setKeyFor(input.choice);
        else toast.error(t("voice.sheet.failed"));
      },
    }),
  );
  const setUp = useMutation(
    orpc.voice.setUp.mutationOptions({
      onSuccess: () => refresh(false),
      onError: () => toast.error(t("voice.sheet.failed")),
    }),
  );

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
  const saving = choose.isPending || callMode.isPending || setUp.isPending;

  const pick = (option: VoiceOption) => {
    if (!owner || saving) return;
    if (option.needs === "key" || keyFor === option.id) {
      setKeyFor(keyFor === option.id ? null : option.id);
      choose.reset();
      return;
    }
    setKeyFor(null);
    if (option.needs === "setup") {
      if (!voice.settingUp) setUp.mutate({ botId });
      return;
    }
    prepareHello();
    choose.mutate({ botId, everyBot, choice: option.id });
  };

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
                onCheckedChange={(next) => {
                  hello.current?.done();
                  setKeyFor(null);
                  choose.reset();
                  setEveryBot(next);
                }}
              />
            }
            wrap
          />
        </ListGroup>
      ) : null}
      <ul className="card overflow-hidden">
        {voice.options.map((option) => {
          const inUse = voice.inUse === option.id;
          const busy = choose.isPending && choose.variables?.choice === option.id;
          return (
            <li key={option.id} className="not-first:separator-t" data-voice-option={option.id}>
              <button
                type="button"
                onClick={() => pick(option)}
                disabled={!owner || saving}
                aria-current={inUse || undefined}
                aria-expanded={
                  option.needs === "key" || keyFor === option.id ? keyFor === option.id : undefined
                }
                className="flex min-h-15 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors select-none hover:bg-fill-2 focus-visible:-outline-offset-2 disabled:hover:bg-transparent"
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
                <Trailing
                  option={option}
                  inUse={inUse}
                  busy={busy || (option.needs === "setup" && voice.settingUp)}
                  owner={owner}
                />
              </button>
              {keyFor === option.id && owner ? (
                <KeyForm
                  choice={option.id}
                  name={name}
                  everyBot={everyBot}
                  pending={saving}
                  error={
                    errorCode(choose.error) === "KEY_REJECTED"
                      ? t("voice.sheet.keyRejected")
                      : errorCode(choose.error) === "KEY_NEEDED"
                        ? t("voice.sheet.keyNeeded")
                        : null
                  }
                  onKey={(key) => {
                    prepareHello();
                    choose.mutate({ botId, everyBot, choice: option.id, key });
                  }}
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
      <p className="px-4 text-footnote text-pretty text-ink-2">
        {t("voice.sheet.details", {
          name,
          hearing: voice.hearing ?? t("voice.sheet.nothing"),
          speaking: voice.speaking ?? t("voice.sheet.nothing"),
        })}
        {!voice.hears ? ` · ${t("voice.sheet.cantHear")}` : ""}
        {!voice.speaks ? ` · ${t("voice.sheet.cantSpeak")}` : ""}
      </p>
      {!owner && access.isSuccess ? (
        <p className="px-4 text-footnote text-pretty text-ink-2">{t("voice.sheet.member")}</p>
      ) : null}
      <CallModes
        botId={botId}
        name={name}
        everyBot={everyBot}
        disabled={!owner || saving}
        choose={callMode}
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
              className="bg-elevated pr-12 font-mono"
            />
            <IconButton
              onClick={() => setReveal((on) => !on)}
              label={reveal ? t("voice.sheet.hideKey") : t("voice.sheet.showKey")}
              size="md"
              className="absolute top-1/2 right-1 -translate-y-1/2"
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
