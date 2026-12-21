import type { SignInOption, TerminalSignIn } from "@novogent/api/schemas/accounts";
import { clock, secondsLeft, useSignIn, type SignIn } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants, IconButton } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Spinner } from "@novogent/ui/components/spinner";
import { cn } from "@novogent/ui/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { client, orpc } from "@/utils/orpc";

import { useModelHome } from "./model-home";

/** Copies text, or selects it where the page is not a secure context (plain http on a LAN). */
async function copyText(text: string, fallback: () => void): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    fallback();
    return false;
  }
}

/**
 * Signing in to an account: pick the account (none to pick with one), then copy the code and open
 * the provider's page in a new tab, or sign in on the provider's own page; Hermes notices when the
 * person is done. `terminal` lists the accounts a provider lets sign in only from the server's
 * terminal, each with its command.
 */
export function SignInPanel({
  ways,
  terminal = [],
  onConnected,
}: {
  ways: SignInOption[];
  terminal?: TerminalSignIn[];
  onConnected: (name: string) => void;
}) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState(ways.find((w) => !w.connected)?.id ?? ways[0]?.id ?? "");
  const name = ways.find((w) => w.id === chosen)?.name ?? "";
  const { home } = useModelHome();
  const signIn = useSignIn(client, home, () => onConnected(name));
  const { flow } = signIn;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  if (ways.length === 0) {
    return terminal.length > 0 ? (
      <TerminalSignIns rows={terminal} />
    ) : (
      <p className="text-subhead text-ink-2">{t("accounts.signIn.none")}</p>
    );
  }

  if (flow.status === "waiting" && flow.code === null) {
    return <PageSignIn signIn={signIn} name={name} url={flow.url} />;
  }

  if (flow.status === "waiting" && flow.code !== null) {
    const code = flow.code;
    const left = secondsLeft(flow.expiresAt, signIn.now);
    const select = () => {
      const node = document.getElementById("sign-in-code");
      if (node) window.getSelection()?.selectAllChildren(node);
    };
    return (
      <div>
        <p className="text-subhead text-pretty text-ink-2">
          {t("accounts.signIn.codeIntro", { name })}
        </p>
        <button
          type="button"
          onClick={() => void copyText(code, select).then(setCopied)}
          className="pressable mt-3 flex w-full flex-col items-center card pt-5 pb-3 ring-1 ring-line ring-inset hover:bg-elevated-hover"
        >
          <span
            id="sign-in-code"
            className="font-mono text-large font-medium tracking-code tabular-nums select-all"
          >
            {code}
          </span>
          <span
            aria-live="polite"
            className="mt-1.5 flex h-5 items-center gap-1 text-caption font-medium text-ink-2"
          >
            {copied ? (
              <Check className="size-3.25 text-success" aria-hidden />
            ) : (
              <Copy className="size-3" aria-hidden />
            )}
            {copied ? t("accounts.signIn.copied") : t("accounts.signIn.copy")}
          </span>
        </button>
        <a
          href={flow.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => void copyText(code, () => undefined).then(setCopied)}
          className={cn(buttonVariants({ variant: "primary", size: "lg" }), "mt-3")}
        >
          {t("accounts.signIn.open", { name })}
          <ArrowUpRight aria-hidden />
        </a>
        <div className="mt-4 flex items-center gap-2 text-footnote">
          <Spinner className="size-3.5 text-ink-2" />
          <span role="status" className="min-w-0 truncate text-ink-2">
            {t("accounts.signIn.waiting")}
          </span>
          <span className="ml-auto shrink-0 text-ink-2 tabular-nums">
            {t("accounts.signIn.expires", { time: clock(left) })}
          </span>
        </div>
        <div className="mt-3">
          <Button size="lg" onClick={signIn.cancel}>
            {t("accounts.cancel")}
          </Button>
        </div>
      </div>
    );
  }

  if (flow.status === "expired" || flow.status === "failed") {
    const copy =
      flow.status === "expired"
        ? {
            title: t("accounts.signIn.expiredTitle"),
            body: t("accounts.signIn.expiredBody"),
            retry: t("accounts.signIn.newCode"),
          }
        : flow.reason === "declined"
          ? {
              title: t("accounts.signIn.declinedTitle"),
              body: t("accounts.signIn.declinedBody", { name }),
              retry: t("accounts.signIn.retry"),
            }
          : flow.reason === "disabled"
            ? {
                title: t("accounts.signIn.disabledTitle"),
                body: t("accounts.signIn.disabledBody"),
                retry: t("accounts.signIn.retry"),
              }
            : {
                title: t("accounts.signIn.failedTitle", { name }),
                body: t("accounts.signIn.failedBody", { name }),
                retry: t("accounts.signIn.retry"),
              };
    return (
      <div role="alert" className="space-y-4 text-center">
        <div>
          <p className="text-body font-semibold">{copy.title}</p>
          <p className="mx-auto mt-1 max-w-76 text-subhead text-balance text-ink-2">{copy.body}</p>
        </div>
        <Button variant="primary" size="lg" onClick={() => signIn.start(chosen)}>
          {copy.retry}
        </Button>
        <Button size="lg" onClick={signIn.cancel}>
          {t("accounts.signIn.other")}
        </Button>
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (chosen) signIn.start(chosen);
      }}
    >
      {ways.length > 1 ? (
        <fieldset>
          <legend className="px-4 pb-2 text-footnote font-semibold text-ink-2">
            {t("accounts.signIn.choose")}
          </legend>
          <div className="card overflow-hidden">
            {ways.map((way) => (
              <label
                key={way.id}
                className="flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2.5 not-first:separator-t has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-focus-ring"
              >
                <input
                  type="radio"
                  name="sign-in-account"
                  value={way.id}
                  checked={chosen === way.id}
                  onChange={() => setChosen(way.id)}
                  className="size-4.5 shrink-0 accent-accent"
                />
                <span className="min-w-0 flex-1 truncate text-body">{way.name}</span>
                {way.connected ? (
                  <span className="shrink-0 text-footnote text-ink-2">
                    {t("accounts.connected")}
                  </span>
                ) : null}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <Button
        variant="primary"
        size="lg"
        type="submit"
        disabled={!chosen}
        busy={flow.status === "starting"}
      >
        {flow.status === "starting"
          ? t("accounts.signIn.starting")
          : ways.length === 1 && ways[0]?.connected
            ? t("accounts.service.signInAgain")
            : t("accounts.ways.account")}
      </Button>
      {terminal.length > 0 ? <TerminalSignIns rows={terminal} /> : null}
    </form>
  );
}

/**
 * Accounts signed in to only from a terminal on the server: each command, ready to copy, and a
 * way to look again once the person has run it there.
 */
export function TerminalSignIns({ rows }: { rows: TerminalSignIn[] }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { home } = useModelHome();
  const [copied, setCopied] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <section aria-labelledby="terminal-sign-in" className="space-y-2 pt-2">
      <h3 id="terminal-sign-in" className="px-4 text-footnote font-semibold text-ink-2">
        {t("accounts.signIn.terminalTitle")}
      </h3>
      <p className="px-4 text-footnote text-pretty text-ink-2">
        {t("accounts.signIn.terminalBody")}
      </p>
      <ul className="card overflow-hidden">
        {rows.map((row) => (
          <li key={row.id} className="px-4 py-3 not-first:separator-t">
            <p className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate text-body">{row.name}</span>
              {row.connected ? (
                <span className="shrink-0 text-footnote text-ink-2">{t("accounts.connected")}</span>
              ) : null}
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              <code
                id={`terminal-${row.id}`}
                className="min-w-0 flex-1 truncate rounded-md bg-elevated px-2.5 py-1.5 font-mono text-footnote select-all"
              >
                {row.command}
              </code>
              <IconButton
                onClick={() =>
                  void copyText(row.command, () => {
                    const node = document.getElementById(`terminal-${row.id}`);
                    if (node) window.getSelection()?.selectAllChildren(node);
                  }).then((ok) => setCopied(ok ? row.id : null))
                }
                label={t("accounts.signIn.terminalCopy", { name: row.name })}
              >
                {copied === row.id ? (
                  <Check className="text-success" aria-hidden />
                ) : (
                  <Copy aria-hidden />
                )}
              </IconButton>
            </div>
          </li>
        ))}
      </ul>
      <span aria-live="polite" className="sr-only">
        {copied ? t("accounts.signIn.terminalCopied") : ""}
      </span>
      <Button
        size="lg"
        busy={checking}
        onClick={() => {
          setChecking(true);
          void queryClient
            .invalidateQueries({ queryKey: orpc.accounts.key({ input: { home } }) })
            .finally(() => setChecking(false));
        }}
      >
        {t("accounts.signIn.checkAgain")}
      </Button>
    </section>
  );
}

/**
 * Signing in on the provider's own page. The page sends the person back to an address on the
 * server; from another device that address does not open, so the person pastes it here instead.
 */
function PageSignIn({ signIn, name, url }: { signIn: SignIn; name: string; url: string }) {
  const { t } = useTranslation();
  const [address, setAddress] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "refused">("idle");
  const flow = signIn.flow;
  const left = flow.status === "waiting" ? secondsLeft(flow.expiresAt, signIn.now) : 0;

  return (
    <div>
      <p className="text-subhead text-pretty text-ink-2">
        {t("accounts.signIn.pageIntro", { name })}
      </p>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(buttonVariants({ variant: "primary", size: "lg" }), "mt-3")}
      >
        {t("accounts.signIn.openPage", { name })}
        <ArrowUpRight aria-hidden />
      </a>
      <div className="mt-4 flex items-center gap-2 text-footnote">
        <Spinner className="size-3.5 text-ink-2" />
        <span role="status" className="min-w-0 truncate text-ink-2">
          {t("accounts.signIn.waiting")}
        </span>
        <span className="ml-auto shrink-0 text-ink-2 tabular-nums">
          {t("accounts.signIn.expires", { time: clock(left) })}
        </span>
      </div>
      <form
        className="mt-5 space-y-3 card p-4"
        onSubmit={(event) => {
          event.preventDefault();
          const typed = address.trim();
          if (!typed || state === "sending") return;
          setState("sending");
          void signIn.submit(typed).then((ok) => setState(ok ? "idle" : "refused"));
        }}
      >
        <div>
          <p className="text-body font-medium">{t("accounts.signIn.pasteTitle")}</p>
          <p className="mt-0.5 text-footnote text-pretty text-ink-2">
            {t("accounts.signIn.pasteHint")}
          </p>
        </div>
        <Field
          label={t("accounts.signIn.pasteLabel")}
          error={state === "refused" ? t("accounts.signIn.pasteRejected") : null}
        >
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type="url"
              inputMode="url"
              value={address}
              onChange={(event) => {
                setAddress(event.target.value);
                if (state === "refused") setState("idle");
              }}
              placeholder={t("accounts.signIn.pastePlaceholder")}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="bg-elevated"
            />
          )}
        </Field>
        <Button size="lg" type="submit" disabled={!address.trim()} busy={state === "sending"}>
          {state === "sending"
            ? t("accounts.signIn.pasteChecking")
            : t("accounts.signIn.pasteSubmit")}
        </Button>
      </form>
      <div className="mt-3">
        <Button size="lg" onClick={signIn.cancel}>
          {t("accounts.cancel")}
        </Button>
      </div>
    </div>
  );
}
