import type { VoiceChoice, VoiceOption, VoiceStatus } from "@novogent/api/schemas/voice";
import { errorCode } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Spinner } from "@novogent/ui/components/spinner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Eye, EyeOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { CallModes } from "./call-modes";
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
 * works. `botId` is the Bot whose state the sheet reads; a choice applies to every Bot.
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
      description={t("voice.sheet.description")}
      {...(hue === undefined ? {} : { hue })}
    >
      <VoiceChoices botId={botId} name={name} />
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
  // Made inside the tap, so a phone lets the hello play once the voice is saved.
  const hello = useRef<{ player: VoicePlayer; done: () => void } | null>(null);
  const prepareHello = () => {
    hello.current?.done();
    const wire = new VoiceWire(botId);
    const player = new VoicePlayer(wire, { playback: true });
    const done = () => {
      player.close();
      wire.close();
    };
    player.onIdle = done;
    player.onProblem = done;
    hello.current = { player, done };
  };
  useEffect(() => () => hello.current?.done(), []);

  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.voice.status.key() });
  const choose = useMutation(
    orpc.voice.choose.mutationOptions({
      onSuccess: (_result, input) => {
        setKeyFor(null);
        void refresh();
        toast(t("voice.sheet.saved", { name: t(`voice.sheet.options.${input.choice}`) }));
        hello.current?.player.say(t("voice.sheet.hello", { name }));
      },
      onError: (error) => {
        if (errorCode(error) === "KEY_NEEDED") return;
        if (errorCode(error) !== "KEY_REJECTED") toast.error(t("voice.sheet.failed"));
      },
    }),
  );
  const setUp = useMutation(
    orpc.voice.setUp.mutationOptions({
      onSuccess: () => void refresh(),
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

  const pick = (option: VoiceOption) => {
    if (!owner || choose.isPending) return;
    if (option.needs === "key") {
      setKeyFor(keyFor === option.id ? null : option.id);
      choose.reset();
      return;
    }
    if (option.needs === "setup") {
      if (!voice.settingUp) setUp.mutate({ botId });
      return;
    }
    prepareHello();
    choose.mutate({ choice: option.id });
  };

  return (
    <div className="space-y-3 pb-1">
      <ul className="card overflow-hidden">
        {voice.options.map((option) => {
          const inUse = voice.inUse === option.id;
          const busy = choose.isPending && choose.variables?.choice === option.id;
          return (
            <li key={option.id} className="not-first:separator-t" data-voice-option={option.id}>
              <button
                type="button"
                onClick={() => pick(option)}
                disabled={!owner}
                aria-current={inUse || undefined}
                aria-expanded={option.needs === "key" ? keyFor === option.id : undefined}
                className="flex min-h-15 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors select-none hover:bg-fill-2 focus-visible:-outline-offset-2 disabled:hover:bg-transparent"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-body">{t(`voice.sheet.options.${option.id}`)}</span>
                  <span className="block text-footnote text-pretty text-ink-2">
                    {option.needs === "setup"
                      ? voice.settingUp
                        ? t("voice.sheet.settingUpNote")
                        : t("voice.sheet.needsSetupNote")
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
                  pending={choose.isPending}
                  error={
                    errorCode(choose.error) === "KEY_REJECTED"
                      ? t("voice.sheet.keyRejected")
                      : errorCode(choose.error) === "KEY_NEEDED"
                        ? t("voice.sheet.keyNeeded")
                        : null
                  }
                  onKey={(key) => {
                    prepareHello();
                    choose.mutate({ choice: option.id, key });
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
          hearing: voice.hearing ?? t("voice.sheet.nothing"),
          speaking: voice.speaking ?? t("voice.sheet.nothing"),
        })}
        {!voice.hears ? ` · ${t("voice.sheet.cantHear")}` : ""}
        {!voice.speaks ? ` · ${t("voice.sheet.cantSpeak")}` : ""}
      </p>
      {!owner && access.isSuccess ? (
        <p className="px-4 text-footnote text-pretty text-ink-2">{t("voice.sheet.member")}</p>
      ) : null}
      <CallModes botId={botId} owner={owner} />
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

/** A service's API key in a masked field; it goes to Hermes for every Bot and is never shown again. */
function KeyForm({
  choice,
  pending,
  error,
  onKey,
}: {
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
        if (value.trim()) onKey(value.trim());
      }}
    >
      <Field
        label={t("voice.sheet.keyLabel", { name: t(`voice.sheet.options.${choice}`) })}
        hint={t("voice.sheet.keyPrivacy")}
        error={error}
      >
        {({ id, describedBy, invalid }) => (
          <div className="relative">
            <Input
              id={id}
              type={reveal ? "text" : "password"}
              value={value}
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
        {pending ? t("voice.sheet.checking") : t("voice.sheet.useKey")}
      </Button>
    </form>
  );
}
