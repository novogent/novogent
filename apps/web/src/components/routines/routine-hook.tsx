import { sampleOf, type HookSigner, type RoutineHook } from "@novogent/api/schemas/routines";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Input, Textarea } from "@novogent/ui/components/field";
import { Switch } from "@novogent/ui/components/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, FlaskConical, KeyRound, Webhook } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { useCopy } from "@/components/chat/use-copy";
import { RestartMessaging } from "@/components/messaging/notices";
import { SERVER_URL } from "@/lib/server-url";
import { orpc } from "@/utils/orpc";

import { Choices, Field } from "./controls";
import { useFailureText } from "./use-words";

const SIGNERS: HookSigner[] = ["standard", "github", "gitlab", "linear"];
/** While Hermes starts its listener, the state is read again this often. */
const STARTING_POLL_MS = 3000;

/** The full address a service calls: this client's server address with the webhook's path. */
const addressOf = (path: string) => `${SERVER_URL}${path}`;

/** An address only this machine or its network reaches, which a service on the internet cannot call. */
function isPrivate(address: string): boolean {
  try {
    const host = new URL(address).hostname.replace(/^\[|\]$/g, "");
    return (
      host === "localhost" ||
      host.endsWith(".local") ||
      host === "::1" ||
      /^(127|10)\./.test(host) ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^f[cd][0-9a-f]{2}:/i.test(host)
    );
  } catch {
    return false;
  }
}

/**
 * Starting a routine from a webhook: an address another service (GitHub, a form, a script) calls,
 * with the secret it signs each call with. Hermes runs the routine for a signed call only. The
 * superadmin sets it up, turns it on or off and replaces its secret; everyone sees whether it is on.
 */
export function RoutineHookSection({
  botId,
  routineId,
  routineName,
  heading: Heading,
  headingClass,
  onStarted,
}: {
  botId: string;
  routineId: string;
  routineName: string;
  /** The level of the section's heading inside the routine's card. */
  heading: "h2" | "h3";
  headingClass: string;
  /** A trial call started a run. */
  onStarted: () => void;
}) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const failureText = useFailureText();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const superadmin = access.data?.superadmin === true;
  const input = { botId, routineId };
  const hook = useQuery({
    ...orpc.routines.hook.queryOptions({ input }),
    meta: { ownErrorState: true },
    refetchInterval: (query) =>
      query.state.data?.listener === "starting" ? STARTING_POLL_MS : false,
  });
  const [editing, setEditing] = useState(false);
  const [trying, setTrying] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const toggle = useMutation(orpc.routines.setHookOn.mutationOptions());
  const renew = useMutation(orpc.routines.saveHook.mutationOptions());

  const show = (next: RoutineHook) =>
    queryClient.setQueryData(orpc.routines.hook.queryKey({ input }), next);

  if (!hook.data || (!hook.data.hook && !superadmin)) return null;
  const current = hook.data.hook;

  return (
    <section aria-labelledby="routine-hook">
      <Heading id="routine-hook" className={headingClass}>
        {t("routines.hook.title")}
      </Heading>
      {!current ? (
        <div className="rounded-xl bg-fill-1 px-4 py-3.5">
          <p className="text-footnote text-pretty text-ink-2">{t("routines.hook.intro")}</p>
          <Button
            data-action="hook-set-up"
            icon={<Webhook strokeWidth={2.25} aria-hidden />}
            onClick={() => setEditing(true)}
            className="mt-3"
          >
            {t("routines.hook.setUp")}
          </Button>
        </div>
      ) : (
        <div
          className="space-y-3 rounded-xl bg-fill-1 px-4 py-3"
          data-hook={current.on ? "on" : "off"}
        >
          <div className="flex min-h-11 items-center justify-between gap-3">
            <span className="min-w-0 flex-1">
              <span className="block text-body font-medium">{t("routines.hook.label")}</span>
              <span className="block text-footnote text-ink-2">
                {current.on ? t("routines.hook.on") : t("routines.hook.off")}
              </span>
            </span>
            {superadmin ? (
              <Switch
                checked={current.on}
                label={t("routines.hook.toggle", { name: routineName })}
                disabled={toggle.isPending}
                onCheckedChange={(on) =>
                  toggle.mutate(
                    { ...input, on },
                    {
                      onSuccess: show,
                      onError: (error) =>
                        toast.error(failureText(error, t("routines.hook.toggleFailed"))),
                    },
                  )
                }
              />
            ) : null}
          </div>
          <Address path={current.path} />
          <p className="text-footnote text-ink-2">
            {t("routines.hook.signedAs", { signer: t(`routines.hook.signers.${current.signer}`) })}
            {current.events.length
              ? ` ${t("routines.hook.events", { events: joinList(current.events, i18n.language) })}`
              : ""}
          </p>
          {current.on ? <ListenerNote state={hook.data.listener} botId={botId} /> : null}
          {secret ? (
            <SecretPanel secret={secret} signer={current.signer} onDone={() => setSecret(null)} />
          ) : null}
          {superadmin ? (
            <div className="flex flex-wrap gap-2 pb-1">
              <Button data-action="hook-change" onClick={() => setEditing(true)}>
                {t("routines.hook.change")}
              </Button>
              {current.on && hook.data.listener === "listening" ? (
                <Button
                  data-action="hook-try"
                  icon={<FlaskConical strokeWidth={2.25} aria-hidden />}
                  onClick={() => setTrying(true)}
                >
                  {t("routines.hook.trial.open")}
                </Button>
              ) : null}
              <Button
                data-action="hook-new-secret"
                icon={<KeyRound strokeWidth={2.25} aria-hidden />}
                busy={renew.isPending}
                onClick={() =>
                  renew.mutate(
                    { ...input, signer: current.signer, events: current.events, newSecret: true },
                    {
                      onSuccess: ({ secret: made, ...next }) => {
                        show(next);
                        setSecret(made);
                      },
                      onError: (error) =>
                        toast.error(failureText(error, t("routines.hook.saveFailed"))),
                    },
                  )
                }
              >
                {t("routines.hook.newSecret")}
              </Button>
            </div>
          ) : null}
        </div>
      )}
      {superadmin ? (
        <HookSheet
          open={editing}
          onOpenChange={setEditing}
          routineName={routineName}
          botId={botId}
          routineId={routineId}
          current={current}
          onSaved={({ secret: made, ...next }) => {
            show(next);
            setSecret(made);
            setEditing(false);
            toast.success(t("routines.hook.saved"));
          }}
        />
      ) : null}
      {superadmin && current ? (
        <TrialSheet
          open={trying}
          onOpenChange={setTrying}
          routineName={routineName}
          botId={botId}
          routineId={routineId}
          events={current.events}
          onStarted={() => {
            setTrying(false);
            onStarted();
          }}
        />
      ) : null}
    </section>
  );
}

function Address({ path }: { path: string }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  const address = addressOf(path);
  return (
    <div>
      <div className="flex items-center gap-2 rounded-lg bg-fill-2 py-1 pe-1 ps-3">
        <code
          data-hook-address
          className="min-w-0 flex-1 truncate font-mono text-footnote"
          dir="ltr"
        >
          {address}
        </code>
        <IconButton
          size="md"
          label={copied ? t("routines.hook.copied") : t("routines.hook.copyAddress")}
          onClick={() => void copy(address)}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        </IconButton>
      </div>
      {isPrivate(address) ? (
        <p className="mt-1.5 px-3 text-footnote text-pretty text-ink-2">
          {t("routines.hook.privateAddress")}
        </p>
      ) : null}
    </div>
  );
}

function ListenerNote({ state, botId }: { state: RoutineHook["listener"]; botId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  if (state === "listening") return null;
  if (state === "starting")
    return (
      <p role="status" className="text-footnote text-ink-2">
        {t("routines.hook.listener.starting")}
      </p>
    );
  return (
    <div role="status" className="rounded-lg px-3 py-2.5 ring-[0.5px] ring-line-strong">
      <p className="text-footnote text-pretty text-ink-2">
        {state === "off" ? t("routines.hook.listener.off") : t("routines.hook.listener.waiting")}
      </p>
      {state === "waiting" ? (
        <div className="mt-2">
          <RestartMessaging
            botId={botId}
            onRestarted={() =>
              queryClient.invalidateQueries({ queryKey: orpc.routines.hook.key() })
            }
          />
        </div>
      ) : null}
    </div>
  );
}

function SecretPanel({
  secret,
  signer,
  onDone,
}: {
  secret: string;
  signer: HookSigner;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  return (
    <div role="status" className="rounded-lg bg-accent-soft px-3 py-3">
      <p className="text-subhead font-semibold">{t("routines.hook.secret.title")}</p>
      <p className="mt-0.5 text-footnote text-pretty text-ink-2">
        {t("routines.hook.secret.body")}
      </p>
      <div className="mt-2 flex items-center gap-2 rounded-lg bg-bg py-1 pe-1 ps-3">
        <code
          data-hook-secret
          className="min-w-0 flex-1 truncate font-mono text-footnote"
          dir="ltr"
        >
          {secret}
        </code>
        <IconButton
          size="md"
          label={copied ? t("routines.hook.copied") : t("routines.hook.secret.copy")}
          onClick={() => void copy(secret)}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        </IconButton>
      </div>
      <p className="mt-2 text-footnote text-pretty text-ink-2">
        {t(`routines.hook.signerHints.${signer}`)}
      </p>
      <Button onClick={onDone} className="mt-2">
        {t("routines.hook.secret.done")}
      </Button>
    </div>
  );
}

/** Sends the webhook a signed call with a sample in it, so a rule is seen to work before a service calls. */
function TrialSheet({
  open,
  onOpenChange,
  routineName,
  botId,
  routineId,
  events,
  onStarted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  routineName: string;
  botId: string;
  routineId: string;
  events: string[];
  onStarted: () => void;
}) {
  const { t } = useTranslation();
  const failureText = useFailureText();
  const formId = useId();
  const eventId = useId();
  const sampleId = useId();
  const [picked, setPicked] = useState<string | null>(null);
  const [written, setWritten] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const attempt = useMutation(orpc.routines.tryHook.mutationOptions());

  const event = picked && events.includes(picked) ? picked : events[0];
  const sample = written ?? JSON.stringify({ message: t("routines.hook.trial.example") }, null, 2);
  const bad = sampleOf(sample) === null;

  const submit = () => {
    if (bad || attempt.isPending) return;
    setFailure(null);
    attempt.mutate(
      { botId, routineId, sample, ...(event ? { event } : {}) },
      {
        onSuccess: ({ trial }) => {
          if (trial === "started") onStarted();
          else setFailure(t(`routines.hook.trial.${trial}`));
        },
        onError: (error) => setFailure(failureText(error, t("routines.hook.trial.failed"))),
      },
    );
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setFailure(null);
        onOpenChange(next);
      }}
      title={t("routines.hook.trial.title", { name: routineName })}
      description={t("routines.hook.trial.intro")}
      footer={
        <div>
          {failure ? (
            <p role="alert" className="mb-2.5 text-center text-footnote text-danger">
              {failure}
            </p>
          ) : null}
          <Button
            type="submit"
            form={formId}
            data-action="hook-try-send"
            variant="primary"
            size="lg"
            disabled={bad}
            busy={attempt.isPending}
          >
            {t("routines.hook.trial.send")}
          </Button>
        </div>
      }
    >
      <form
        id={formId}
        className="space-y-6"
        onSubmit={(submitted) => {
          submitted.preventDefault();
          submit();
        }}
      >
        {event && events.length > 1 ? (
          <Field label={t("routines.hook.trial.event")} labelId={eventId}>
            <Choices
              labelledBy={eventId}
              value={event}
              options={events.map((each) => ({ value: each, label: each }))}
              onChange={setPicked}
            />
          </Field>
        ) : null}
        <Field
          label={t("routines.hook.trial.sample")}
          labelFor={sampleId}
          hint={t("routines.hook.trial.sampleHint")}
        >
          <Textarea
            id={sampleId}
            value={sample}
            maxLength={100_000}
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
            aria-invalid={bad}
            onChange={(changed) => setWritten(changed.target.value)}
            className="max-h-80 font-mono text-footnote"
          />
          {bad ? (
            <p role="alert" className="px-4 text-footnote text-danger">
              {t("routines.hook.trial.sampleBad")}
            </p>
          ) : null}
        </Field>
      </form>
    </Sheet>
  );
}

function HookSheet({
  open,
  onOpenChange,
  routineName,
  botId,
  routineId,
  current,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  routineName: string;
  botId: string;
  routineId: string;
  current: RoutineHook["hook"];
  onSaved: (saved: RoutineHook & { secret: string | null }) => void;
}) {
  const { t } = useTranslation();
  const failureText = useFailureText();
  const formId = useId();
  const signerId = useId();
  const eventsId = useId();
  const secretId = useId();
  const [signer, setSigner] = useState<HookSigner>("standard");
  const [events, setEvents] = useState("");
  const [secret, setSecret] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const save = useMutation(orpc.routines.saveHook.mutationOptions());

  useEffect(() => {
    if (!open) return;
    setSigner(current?.signer ?? "standard");
    setEvents(current?.events.join(", ") ?? "");
    setSecret("");
    setFailure(null);
    // Only an opening resets the form; a refetch while it is open keeps the person's edits.
  }, [open]);

  const list = events
    .split(",")
    .map((each) => each.trim())
    .filter(Boolean);
  const pasted = secret.trim();
  const badSecret = pasted !== "" && !/^[\x21-\x7e]{16,256}$/.test(pasted);

  const submit = () => {
    if (badSecret || save.isPending) return;
    setFailure(null);
    save.mutate(
      { botId, routineId, signer, events: list, ...(pasted ? { secret: pasted } : {}) },
      {
        onSuccess: onSaved,
        onError: (error) => setFailure(failureText(error, t("routines.hook.saveFailed"))),
      },
    );
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("routines.hook.sheet.title", { name: routineName })}
      description={t("routines.hook.intro")}
      footer={
        <div>
          {failure ? (
            <p role="alert" className="mb-2.5 text-center text-footnote text-danger">
              {failure}
            </p>
          ) : null}
          <Button
            type="submit"
            form={formId}
            data-action="hook-save"
            variant="primary"
            size="lg"
            disabled={badSecret}
            busy={save.isPending}
          >
            {save.isPending ? t("routines.hook.sheet.saving") : t("routines.hook.sheet.save")}
          </Button>
        </div>
      }
    >
      <form
        id={formId}
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Field label={t("routines.hook.sheet.signer")} labelId={signerId}>
          <Choices
            labelledBy={signerId}
            value={signer}
            options={SIGNERS.map((each) => ({
              value: each,
              label: t(`routines.hook.signers.${each}`),
            }))}
            onChange={setSigner}
          />
          <p className="px-4 text-footnote text-pretty text-ink-2">
            {t(`routines.hook.signerHints.${signer}`)}
          </p>
        </Field>
        <Field
          label={t("routines.hook.sheet.events")}
          labelFor={eventsId}
          hint={t("routines.hook.sheet.eventsHint")}
        >
          <Input
            id={eventsId}
            value={events}
            maxLength={600}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setEvents(event.target.value)}
            className="font-mono"
          />
        </Field>
        <Field
          label={t("routines.hook.sheet.secret")}
          labelFor={secretId}
          hint={current ? t("routines.hook.sheet.secretKeep") : t("routines.hook.sheet.secretHint")}
        >
          <Input
            id={secretId}
            value={secret}
            maxLength={256}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={badSecret}
            onChange={(event) => setSecret(event.target.value)}
            className="font-mono"
          />
          {badSecret ? (
            <p role="alert" className="px-4 text-footnote text-danger">
              {t("routines.hook.sheet.secretBad")}
            </p>
          ) : null}
        </Field>
      </form>
    </Sheet>
  );
}
