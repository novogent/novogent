import type { ComputerView } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Check, Copy, Monitor, TriangleAlert } from "lucide-react";
import { Fragment, useState, type FormEvent } from "react";

import { SecretField } from "@/components/connections/fields";
import { Sheet } from "@/components/bot-page/sheet";

type SetupView = Extract<ComputerView, { kind: "needs-setup" | "setting-up" | "setup-failed" }>;

/**
 * Setting up computers on the server: what it installs and what it takes, then the install's
 * progress with its latest line, and at the end what to do when it could not finish. Only the
 * superadmin starts it; everyone else reads who can.
 */
export function ComputerSetup({
  view,
  name,
  starting,
  onStart,
  onCheck,
}: {
  view: SetupView;
  name: string;
  starting: boolean;
  onStart: () => void;
  onCheck: () => void;
}) {
  const { t } = useTranslation();
  if (view.kind === "setting-up") {
    return (
      <section aria-labelledby="computer-setup" className="rounded-xl bg-fill-1 p-4" aria-busy>
        <h2 id="computer-setup" className="text-subhead font-semibold">
          <span className="text-shimmer">
            {view.asking ? t("computer.setup.asking") : t("computer.setup.running")}
          </span>
        </h2>
        <p className="mt-1 text-footnote text-ink-2">{t("computer.setup.runningHint")}</p>
        {view.line ? (
          <p
            className="mt-2 truncate font-mono text-caption text-ink-2 select-text"
            aria-live="polite"
          >
            {view.line}
          </p>
        ) : null}
      </section>
    );
  }

  if (view.kind === "setup-failed") {
    const body = !view.command
      ? t("computer.setup.failedPlain")
      : view.needsRoot
        ? t("computer.setup.failedRoot")
        : t("computer.setup.failed");
    return (
      <section aria-labelledby="computer-setup" className="rounded-xl bg-fill-1 p-4" role="alert">
        <div className="flex items-start gap-3">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <div className="min-w-0 flex-1">
            <h2 id="computer-setup" className="text-subhead font-semibold">
              {t("computer.setup.failedTitle")}
            </h2>
            <p className="mt-1 text-footnote text-ink-2">{body}</p>
          </div>
        </div>
        {view.command ? <CopyLine text={view.command} /> : null}
        {view.line ? (
          <p className="mt-3 text-caption text-ink-2">
            {t("computer.setup.lastLine")}:{" "}
            <span className="font-mono break-all select-text">{view.line}</span>
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button data-computer-action="check-again" onClick={onCheck}>
            {t("computer.setup.checkAgain")}
          </Button>
          {view.canSetUp ? (
            <Button
              variant="primary"
              data-computer-action="set-up"
              onClick={onStart}
              busy={starting}
            >
              {t("computer.setup.tryAgain")}
            </Button>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="computer-setup" className="rounded-xl bg-fill-1 p-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-md bg-accent-soft text-accent"
        >
          <Monitor className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="computer-setup" className="text-subhead font-semibold">
            {t("computer.setup.title")}
          </h2>
          <p className="mt-1 text-footnote text-ink-2">
            {view.canSetUp ? t("computer.setup.body") : t("computer.setup.member", { name })}
          </p>
        </div>
      </div>
      {view.canSetUp ? (
        <>
          <details className="mt-3 rounded-lg bg-fill-1 px-3 py-2 text-footnote">
            <summary className="cursor-pointer py-1 font-medium text-ink-2">
              {t("computer.setup.whatTitle")}
            </summary>
            <p className="pb-1 text-ink-2">{t("computer.setup.what")}</p>
          </details>
          <Button
            variant="primary"
            size="lg"
            data-computer-action="set-up"
            onClick={onStart}
            busy={starting}
            className="mt-4"
          >
            {t("computer.setup.start")}
          </Button>
        </>
      ) : null}
    </section>
  );
}

/**
 * Hermes asking for the server's sudo password to install the programs. What the person types
 * goes straight to Hermes in the answer; the field is emptied once it is sent.
 */
export function SetupPasswordSheet({
  open,
  sending,
  onAnswer,
}: {
  open: boolean;
  sending: boolean;
  onAnswer: (password: string | null) => void;
}) {
  const { t } = useTranslation();
  const [password, setPassword] = useState("");
  const answer = (value: string | null) => {
    setPassword("");
    onAnswer(value);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (password) answer(password);
  };
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) answer(null);
      }}
      title={t("computer.password.title")}
      description={t("computer.password.description")}
    >
      <form onSubmit={submit} className="grid gap-4 pt-1">
        <SecretField
          id="computer-password"
          label={t("computer.password.label")}
          value={password}
          onChange={setPassword}
          autoComplete="off"
          autoFocus
        />
        <Button type="submit" variant="primary" size="lg" disabled={!password} busy={sending}>
          {t("computer.password.submit")}
        </Button>
        <Button
          variant="quiet"
          data-computer-action="decline-password"
          onClick={() => answer(null)}
          className="w-full"
        >
          {t("computer.password.decline")}
        </Button>
      </form>
    </Sheet>
  );
}

/** A command to run by hand, with its copy button; it wraps after a space, a slash or a colon. */
function CopyLine({ text }: { text: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };
  return (
    <div className="mt-3 flex items-center gap-1 rounded-lg bg-sunken py-1 ps-3 pe-1">
      <code className="min-w-0 flex-1 py-2 font-mono text-footnote">
        {text.split(/(?<=[ /:])/).map((part, index) => (
          <Fragment key={index}>
            {index > 0 ? <wbr /> : null}
            <span className="whitespace-nowrap">{part}</span>
          </Fragment>
        ))}
      </code>
      <IconButton
        size="md"
        onClick={copy}
        label={copied ? t("computer.setup.copied") : t("computer.setup.copy")}
      >
        {copied ? <Check className="text-success" aria-hidden /> : <Copy aria-hidden />}
      </IconButton>
    </div>
  );
}
