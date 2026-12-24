import {
  authenticatorIssuer,
  setupKeyOf,
  useAuthenticator,
  useCodeStep,
  useCompanyLook,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Check, Copy, Download, ShieldCheck } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";

import { useCopy } from "@/components/chat/use-copy";
import { CodeForm } from "@/components/code-form";
import { QrCode } from "@/components/messaging/qr-code";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { ListSkeleton, LoadError } from "@/components/states";
import { saveFile } from "@/lib/save-file";

import { authCalls, useNewSignIn } from "./queries";

type Authenticator = ReturnType<typeof useAuthenticator>;

/** The authenticator app whose code follows the password: turned on, off, and its backup codes. */
export function AuthenticatorSection({ email }: { email: string }) {
  const { t } = useTranslation();
  const look = useCompanyLook();
  const newSignIn = useNewSignIn();
  const app = useAuthenticator(authCalls, {
    issuer: authenticatorIssuer(look?.name || window.location.hostname),
    onDone: (task) => (task === "codes" ? undefined : newSignIn()),
  });

  if (app.pending) return <ListSkeleton label={t("common.loading")} rows={1} />;
  if (app.failed) return <LoadError message={t("security.loadFailed")} onRetry={app.retry} />;

  return (
    <div className="space-y-3">
      <ListGroup
        title={t("security.authenticator.title")}
        footer={t("security.authenticator.footer")}
      >
        <Row
          id="authenticator"
          icon={
            <Tile>
              <ShieldCheck />
            </Tile>
          }
          wrap
          title={t("security.authenticator.title")}
          subtitle={
            app.on || app.hasPassword ? undefined : t("security.authenticator.needsPassword")
          }
          detail={t(app.on ? "security.authenticator.on" : "security.authenticator.off")}
        />
        {app.task || app.on || !app.hasPassword ? null : (
          <ButtonRow
            id="authenticator-on"
            title={t("security.authenticator.turnOn")}
            onClick={() => app.start("on")}
            chevron
          />
        )}
        {app.task || !app.on ? null : (
          <>
            <ButtonRow
              id="authenticator-codes"
              title={t("security.authenticator.newCodes")}
              onClick={() => app.start("codes")}
              chevron
            />
            <ButtonRow
              id="authenticator-off"
              title={t("security.authenticator.turnOff")}
              onClick={() => app.start("off")}
              chevron
            />
          </>
        )}
      </ListGroup>
      <p role="status" className="px-4 text-footnote text-ink-2 empty:hidden">
        {app.done
          ? t(
              app.done === "on"
                ? "security.authenticator.doneOn"
                : app.done === "off"
                  ? "security.authenticator.doneOff"
                  : "security.authenticator.doneCodes",
            )
          : null}
      </p>
      {app.task === null ? null : app.step === "password" ? (
        <PasswordStep app={app} email={email} />
      ) : app.step === "codes" ? (
        <BackupCodesStep app={app} />
      ) : (
        <AppStep app={app} />
      )}
    </div>
  );
}

function PasswordStep({ app, email }: { app: Authenticator; email: string }) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  return (
    <form
      data-authenticator="password"
      className="space-y-3 card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        app.submit();
      }}
    >
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <Field
        label={t("security.authenticator.password")}
        error={app.problem ? t(app.problem) : null}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            ref={input}
            id={id}
            name="authenticator-password"
            type="password"
            autoComplete="current-password"
            value={app.password}
            onChange={(event) => app.setPassword(event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Button variant="primary" size="lg" type="submit" disabled={!app.password} busy={app.busy}>
        {t(
          app.task === "off" ? "security.authenticator.turnOff" : "security.authenticator.continue",
        )}
      </Button>
      <Button size="lg" onClick={app.close}>
        {t("security.authenticator.cancel")}
      </Button>
    </form>
  );
}

/** A step's card, whose title takes the focus as the step replaces the one before. */
function StepCard({
  step,
  title,
  body,
  children,
}: {
  step: string;
  title: string;
  body: string;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section
      data-authenticator={step}
      aria-labelledby="authenticator-step"
      className="space-y-4 card p-5"
    >
      <div className="space-y-1">
        <h2
          id="authenticator-step"
          ref={heading}
          tabIndex={-1}
          className="text-headline outline-none"
        >
          {title}
        </h2>
        <p className="text-subhead text-pretty text-ink-2">{body}</p>
      </div>
      {children}
    </section>
  );
}

function BackupCodesStep({ app }: { app: Authenticator }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  const text = app.backupCodes.join("\n");
  return (
    <StepCard
      step="codes"
      title={t("security.authenticator.codesTitle")}
      body={t("security.authenticator.codesBody")}
    >
      {app.task === "codes" ? (
        <p className="text-subhead text-pretty">{t("security.authenticator.codesReplace")}</p>
      ) : null}
      <ul className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-fill-1 px-4 py-3 text-center font-mono text-body">
        {app.backupCodes.map((code) => (
          <li key={code} data-backup-code>
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          icon={copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          onClick={() => void copy(text)}
        >
          {t(copied ? "security.authenticator.copied" : "security.authenticator.copy")}
        </Button>
        <Button
          icon={<Download aria-hidden />}
          onClick={() =>
            saveFile(
              new Blob([`${text}\n`], { type: "text/plain" }),
              `${t("security.authenticator.fileName")}.txt`,
            )
          }
        >
          {t("security.authenticator.download")}
        </Button>
      </div>
      <Button variant="primary" size="lg" name="codes-saved" onClick={app.codesSaved}>
        {t("security.authenticator.saved")}
      </Button>
    </StepCard>
  );
}

function AppStep({ app }: { app: Authenticator }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  const step = useCodeStep({ verify: app.verify, onDone: app.verified });
  const uri = app.uri ?? "";
  const key = setupKeyOf(uri);
  return (
    <StepCard
      step="app"
      title={t("security.authenticator.appTitle")}
      body={t("security.authenticator.appBody")}
    >
      <div className="mx-auto w-fit rounded-3xl p-2 ring-[0.5px] ring-line-strong">
        <QrCode value={uri} size={200} label={t("security.authenticator.qr")} />
      </div>
      <div className="space-y-2 text-center">
        <p className="text-footnote text-ink-2">{t("security.authenticator.key")}</p>
        <p data-setup-key className="font-mono text-subhead break-words">
          {key}
        </p>
        <Button
          size="sm"
          icon={copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          onClick={() => void copy(key.replaceAll(" ", ""))}
        >
          {t(copied ? "security.authenticator.copied" : "security.authenticator.copyKey")}
        </Button>
      </div>
      <CodeForm step={step} />
      <Button size="lg" disabled={step.busy} onClick={app.close}>
        {t("security.authenticator.cancel")}
      </Button>
    </StepCard>
  );
}
