import type { HookSigner, RoutineHook } from "@novogent/api/schemas/routines";
import {
  useCallWords,
  useRoutineHook,
  useHookForm,
  useHookTrial,
  HOOK_SIGNERS,
  privateAddress,
} from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Input, Textarea } from "@novogent/ui/components/field";
import { Switch } from "@novogent/ui/components/switch";
import { Check, Copy, FlaskConical, KeyRound, Webhook } from "lucide-react";
import { useId, useState } from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { useCopy } from "@/components/chat/use-copy";
import { RestartMessaging } from "@/components/messaging/notices";
import { SERVER_URL } from "@/lib/server-url";

import { Choices, Field } from "./controls";
import { HookRules } from "./hook-rules";
import { RoutineCalls } from "./routine-calls";

/** The full address a service calls: this client's server address with the webhook's path. */
const addressOf = (path: string) => `${SERVER_URL}${path}`;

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
  listsCalls,
  onStarted,
}: {
  botId: string;
  routineId: string;
  routineName: string;
  /** Whether its calls are listed here; a routine that starts by itself lists all that came at once. */
  listsCalls: boolean;
  /** The level of the section's heading inside the routine's card. */
  heading: "h2" | "h3";
  headingClass: string;
  /** A trial call started a run. */
  onStarted: () => void;
}) {
  const { t, i18n } = useTranslation();
  const hook = useRoutineHook(botId, routineId);
  const { superadmin, secret } = hook;
  const words = useCallWords();
  const [editing, setEditing] = useState(false);
  const [trying, setTrying] = useState(false);

  if (!hook.state || (!hook.state.hook && !superadmin)) return null;
  const { hook: current, listener } = hook.state;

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
                disabled={hook.toggling}
                onCheckedChange={hook.setOn}
              />
            ) : null}
          </div>
          <Address path={current.path} />
          <p className="text-footnote text-ink-2">
            {t("routines.hook.signedAs", { signer: t(`routines.hook.signers.${current.signer}`) })}
            {current.events.length
              ? ` ${t("routines.hook.events", { events: joinList(current.events, i18n.language) })}`
              : ""}{" "}
            {t("routines.hook.perHour", { count: current.perHour })}
          </p>
          {current.rules.length ? (
            <div data-hook-rules className="text-footnote">
              <p className="font-semibold">{t("routines.calls.onlyWhen")}</p>
              <ul className="list-disc ps-5 text-ink-2">
                {current.rules.map((rule, at) => (
                  <li key={at} className="break-words">
                    {words.rule(rule)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {current.on ? (
            <ListenerNote state={listener} botId={botId} onRestarted={hook.reread} />
          ) : null}
          {secret ? (
            <SecretPanel secret={secret} signer={current.signer} onDone={hook.hideSecret} />
          ) : null}
          {superadmin ? (
            <div className="flex flex-wrap gap-2 pb-1">
              <Button data-action="hook-change" onClick={() => setEditing(true)}>
                {t("routines.hook.change")}
              </Button>
              {current.on && listener === "listening" ? (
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
                busy={hook.renewing}
                onClick={hook.newSecret}
              >
                {t("routines.hook.newSecret")}
              </Button>
            </div>
          ) : null}
          {listsCalls ? <RoutineCalls botId={botId} routineId={routineId} /> : null}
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
          onSaved={(saved) => {
            hook.saved(saved);
            setEditing(false);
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
      {privateAddress(address) ? (
        <p className="mt-1.5 px-3 text-footnote text-pretty text-ink-2">
          {t("routines.hook.privateAddress")}
        </p>
      ) : null}
    </div>
  );
}

function ListenerNote({
  state,
  botId,
  onRestarted,
}: {
  state: RoutineHook["listener"];
  botId: string;
  onRestarted: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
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
          <RestartMessaging botId={botId} onRestarted={onRestarted} />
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
  const trial = useHookTrial({ botId, routineId, events, onStarted });
  const { event, sample, bad } = trial;
  const formId = useId();
  const eventId = useId();
  const sampleId = useId();
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        trial.forget();
        onOpenChange(next);
      }}
      title={t("routines.hook.trial.title", { name: routineName })}
      description={t("routines.hook.trial.intro")}
      footer={
        <div>
          {trial.failure ? (
            <p role="alert" className="mb-2.5 text-center text-footnote text-danger">
              {trial.failure}
            </p>
          ) : null}
          <Button
            type="submit"
            form={formId}
            data-action="hook-try-send"
            variant="primary"
            size="lg"
            disabled={bad}
            busy={trial.pending}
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
          trial.submit();
        }}
      >
        {event && events.length > 1 ? (
          <Field label={t("routines.hook.trial.event")} labelId={eventId}>
            <Choices
              labelledBy={eventId}
              value={event}
              options={events.map((each) => ({ value: each, label: each }))}
              onChange={trial.setEvent}
            />
          </Field>
        ) : null}
        <Field
          label={t("routines.hook.trial.sample")}
          labelFor={sampleId}
          note={t("routines.hook.trial.sampleHint")}
        >
          <Textarea
            id={sampleId}
            value={sample}
            maxLength={100_000}
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
            aria-invalid={bad}
            onChange={(changed) => trial.setSample(changed.target.value)}
            className="max-h-80 font-mono text-footnote"
          />
          {bad ? (
            <p role="alert" className="px-1 text-footnote text-danger">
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
  const formId = useId();
  const signerId = useId();
  const eventsId = useId();
  const secretId = useId();
  const form = useHookForm({ botId, routineId, current, open, onSaved });
  const { signer, badSecret } = form;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("routines.hook.sheet.title", { name: routineName })}
      description={t("routines.hook.intro")}
      footer={
        <div>
          {form.failure ? (
            <p role="alert" className="mb-2.5 text-center text-footnote text-danger">
              {form.failure}
            </p>
          ) : null}
          <Button
            type="submit"
            form={formId}
            data-action="hook-save"
            variant="primary"
            size="lg"
            disabled={form.bad}
            busy={form.pending}
          >
            {form.pending ? t("routines.hook.sheet.saving") : t("routines.hook.sheet.save")}
          </Button>
        </div>
      }
    >
      <form
        id={formId}
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          form.submit();
        }}
      >
        <Field label={t("routines.hook.sheet.signer")} labelId={signerId}>
          <Choices
            labelledBy={signerId}
            value={signer}
            options={HOOK_SIGNERS.map((each) => ({
              value: each,
              label: t(`routines.hook.signers.${each}`),
            }))}
            onChange={form.setSigner}
          />
          <p className="px-4 text-footnote text-pretty text-ink-2">
            {t(`routines.hook.signerHints.${signer}`)}
          </p>
        </Field>
        <Field
          label={t("routines.hook.sheet.events")}
          labelFor={eventsId}
          note={t("routines.hook.sheet.eventsHint")}
        >
          <Input
            id={eventsId}
            value={form.events}
            maxLength={600}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => form.setEvents(event.target.value)}
            className="font-mono"
          />
        </Field>
        <HookRules form={form} />
        <Field
          label={t("routines.hook.sheet.secret")}
          labelFor={secretId}
          note={current ? t("routines.hook.sheet.secretKeep") : t("routines.hook.sheet.secretHint")}
        >
          <Input
            id={secretId}
            value={form.secret}
            maxLength={256}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={badSecret}
            onChange={(event) => form.setSecret(event.target.value)}
            className="font-mono"
          />
          {badSecret ? (
            <p role="alert" className="px-1 text-footnote text-danger">
              {t("routines.hook.sheet.secretBad")}
            </p>
          ) : null}
        </Field>
      </form>
    </Sheet>
  );
}
