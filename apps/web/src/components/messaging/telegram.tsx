import { telegramTokenSchema, type TelegramSetup } from "@novogent/api/schemas/messaging";
import { telegramBotLink, type ChannelSetupsState } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { useQueryClient } from "@tanstack/react-query";
import { Bot as BotIcon, CircleAlert, Lock, MessagesSquare } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

import {
  channelIssue,
  Heading,
  LinkSteps,
  Live,
  OpenLink,
  SetupHero,
  usePhone,
  useNow,
  type ScreenBot,
  type SetupScreenProps,
} from "./parts";
import { CodeFrame } from "./qr-code";

/** Set up, follow and finish texting a Bot from Telegram. */
export function TelegramScreen({ bot, overview, setups, connected }: SetupScreenProps) {
  const setup = setups.setups?.telegram;
  switch (setup?.phase) {
    case "waiting":
    case "expired":
      return <Waiting name={bot.name} setup={setup} setups={setups} />;
    case "saving":
    case "done":
      return <Finish bot={bot} setup={setup} setups={setups} />;
    case "failed":
      return <Failed bot={bot} setup={setup} setups={setups} />;
    default:
      return overview.channels.telegram.state === "off" ? (
        <Intro bot={bot} overview={overview} setups={setups} />
      ) : (
        <>{connected}</>
      );
  }
}

function Intro({ bot, overview, setups }: Omit<SetupScreenProps, "connected">) {
  const { t } = useTranslation();
  const { id: botId, name, hue } = bot;
  const asking = setups.telegramAsking;
  const points = [
    {
      icon: BotIcon,
      title: t("messaging.telegram.pointBot"),
      body: t("messaging.telegram.pointBotBody", { name }),
    },
    {
      icon: Lock,
      title: t("messaging.telegram.pointYou"),
      body: t("messaging.telegram.pointYouBody"),
    },
    {
      icon: MessagesSquare,
      title: t("messaging.telegram.pointSame", { name }),
      body: t("messaging.telegram.pointSameBody"),
    },
  ];
  return (
    <div className="pt-4">
      <SetupHero botId={botId} hue={hue} platform="telegram" />
      <Heading title={t("messaging.telegram.introTitle", { name })}>
        {t("messaging.telegram.introBody", { name })}
      </Heading>
      <ul className="mt-7 space-y-4 px-1">
        {points.map((point, index) => (
          <li
            key={point.title}
            className="flex animate-rise gap-3.5"
            style={{ animationDelay: `${80 + index * 50}ms` }}
          >
            <span className="grid size-9 flex-none place-items-center rounded-full bg-accent-soft text-ink">
              <point.icon className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 pt-px">
              <span className="block text-subhead font-medium text-ink">{point.title}</span>
              <span className="block text-footnote text-ink-2">{point.body}</span>
            </span>
          </li>
        ))}
      </ul>
      {overview.canManage ? (
        <div className="mt-8">
          <Button
            variant="primary"
            size="lg"
            data-telegram-start
            busy={asking?.phase === "asking"}
            onClick={() => void setups.startTelegram(name)}
          >
            {asking?.phase === "asking"
              ? t("messaging.telegram.starting")
              : t("messaging.telegram.start")}
          </Button>
          {asking?.phase === "refused" ? (
            <p role="alert" className="mt-3 flex justify-center gap-1.5 text-footnote text-ink">
              <CircleAlert className="mt-px size-4 shrink-0 text-danger" aria-hidden />
              {t(`messaging.telegram.startFailed.${asking.reason}`)}
            </p>
          ) : (
            <p className="mt-3 text-center text-footnote text-ink-2">
              {t("messaging.telegram.needsPhone")}
            </p>
          )}
          <TokenLink botId={botId} name={name} />
        </div>
      ) : (
        <Notice className="mt-8 text-center">{t("messaging.ownerOnly")}</Notice>
      )}
    </div>
  );
}

/** "Already have a bot from BotFather?": its token, masked, goes to Hermes and nowhere else. */
function TokenLink({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const field = useId();
  const hint = useId();
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState("");
  const [problem, setProblem] = useState<
    | "messaging.telegram.tokenInvalid"
    | "messaging.telegram.tokenRefused"
    | "messaging.telegram.tokenFailed"
    | ReturnType<typeof channelIssue>
  >(null);
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  if (!open) {
    return (
      <div className="mt-2 flex justify-center">
        <Button variant="quiet" data-token-open onClick={() => setOpen(true)}>
          {t("messaging.telegram.tokenOpen")}
        </Button>
      </div>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const parsed = telegramTokenSchema.safeParse(token);
    if (!parsed.success) {
      setProblem("messaging.telegram.tokenInvalid");
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      const result = await client.messaging.telegramLink({ botId, token: parsed.data });
      if (!result.ok) {
        setProblem("messaging.telegram.tokenRefused");
        return;
      }
      setToken("");
      setOpen(false);
      toast(
        result.restart === "needed"
          ? t("messaging.restart.body")
          : t("messaging.telegram.tokenSaved", { name }),
      );
      await queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
    } catch (error) {
      setProblem(channelIssue(error, true) ?? "messaging.telegram.tokenFailed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="mt-6 animate-fade card p-4 text-start"
    >
      <label htmlFor={field} className="block text-subhead font-medium text-ink">
        {t("messaging.telegram.tokenLabel")}
      </label>
      <Input
        ref={input}
        id={field}
        type="password"
        autoComplete="off"
        spellCheck={false}
        value={token}
        onChange={(event) => {
          setToken(event.target.value);
          setProblem(null);
        }}
        aria-describedby={hint}
        aria-invalid={
          problem === "messaging.telegram.tokenInvalid" ||
          problem === "messaging.telegram.tokenRefused" ||
          undefined
        }
        className="mt-2 bg-elevated ring-[0.5px] ring-line-strong"
      />
      <p id={hint} className="mt-2 text-footnote text-pretty text-ink-2">
        {problem ? (
          <span role="alert" className="flex gap-1.5 text-ink">
            <CircleAlert className="mt-px size-4 shrink-0 text-danger" aria-hidden />
            {t(problem)}
          </span>
        ) : (
          t("messaging.telegram.tokenHint")
        )}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={token.trim() === ""} busy={saving}>
          {saving ? t("messaging.telegram.tokenSaving") : t("messaging.telegram.tokenSave")}
        </Button>
        <Button
          variant="quiet"
          onClick={() => {
            setOpen(false);
            setToken("");
            setProblem(null);
          }}
        >
          {t("messaging.cancel")}
        </Button>
      </div>
    </form>
  );
}

function Waiting({
  name,
  setup,
  setups,
}: {
  name: string;
  setup: TelegramSetup;
  setups: ChannelSetupsState;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const [showCode, setShowCode] = useState(false);
  const now = useNow(setup.phase === "waiting");
  const left = Math.max(0, setup.expiresAt - now);
  const expired = setup.phase === "expired" || left <= 0;
  const codeShown = !phone || showCode;
  const again = () => void setups.startTelegram(name);

  return (
    <div className="pt-2 text-center">
      <h2 className="text-title text-balance">
        {expired
          ? t("messaging.code.expired")
          : phone
            ? t("messaging.telegram.phoneTitle")
            : t("messaging.telegram.scanTitle")}
      </h2>
      <p className="mx-auto mt-1 max-w-80 text-subhead text-balance text-ink-2">
        {expired ? t("messaging.code.expiredBody") : t("messaging.telegram.scanBody", { name })}
      </p>
      {codeShown ? (
        <CodeFrame
          qr={setup.qr}
          size={phone ? 196 : 212}
          expired={expired}
          face={null}
          onNewCode={again}
          className="mt-6"
        />
      ) : null}
      {expired ? (
        !codeShown ? (
          <div className="mt-6">
            <Button variant="primary" size="lg" onClick={again}>
              {t("messaging.code.newCode")}
            </Button>
          </div>
        ) : null
      ) : (
        <>
          <div className="text-start">
            <LinkSteps app="telegram" phone={phone} name={name} />
          </div>
          <div className="mt-6">
            <OpenLink href={setup.link} primary={phone}>
              {phone ? t("messaging.telegram.open") : t("messaging.telegram.openHere")}
            </OpenLink>
          </div>
          <Live label={t("messaging.telegram.waiting")} left={left} />
        </>
      )}
      <div className="mt-1 flex items-center justify-center gap-1">
        {phone && !expired ? (
          <Button variant="quiet" onClick={() => setShowCode((shown) => !shown)}>
            {showCode ? t("messaging.telegram.hideCode") : t("messaging.telegram.showCode")}
          </Button>
        ) : null}
        <Button variant="quiet" data-cancel onClick={setups.cancelTelegram}>
          {t("messaging.cancel")}
        </Button>
      </div>
    </div>
  );
}

/** Saving, then done, as one moment: the working face stays, then smiles as the way to say hi rises in. */
function Finish({
  bot,
  setup,
  setups,
}: {
  bot: ScreenBot;
  setup: TelegramSetup;
  setups: ChannelSetupsState;
}) {
  const { t } = useTranslation();
  const { id: botId, name, hue } = bot;
  const done = setup.phase === "done";
  return (
    <div className="flex flex-col items-center pt-8 pb-2 text-center">
      <SetupHero
        botId={botId}
        hue={hue}
        platform="telegram"
        state={done ? "done" : "working"}
        size={96}
      />
      <div role="status" className="w-full">
        {done ? (
          <div className="animate-rise">
            <Heading title={t("messaging.telegram.doneTitle", { name })}>
              {setup.username
                ? t("messaging.telegram.doneAt", { username: setup.username })
                : t("messaging.telegram.doneBody")}
            </Heading>
          </div>
        ) : (
          <Heading
            title={<span className="text-shimmer">{t("messaging.telegram.saving", { name })}</span>}
          >
            {t("messaging.telegram.savingBody")}
          </Heading>
        )}
      </div>
      <div
        className={`mt-8 grid w-full gap-2 ${done ? "animate-rise" : "invisible"}`}
        aria-hidden={!done}
      >
        {setup.username ? (
          <OpenLink href={telegramBotLink(setup.username)}>
            {t("messaging.telegram.openBot")}
          </OpenLink>
        ) : null}
        <Button size="lg" data-done onClick={setups.cancelTelegram} tabIndex={done ? 0 : -1}>
          {t("messaging.done")}
        </Button>
      </div>
    </div>
  );
}

function Failed({
  bot,
  setup,
  setups,
}: {
  bot: ScreenBot;
  setup: TelegramSetup;
  setups: ChannelSetupsState;
}) {
  const { t } = useTranslation();
  const { id: botId, name, hue } = bot;
  return (
    <div className="flex flex-col items-center pt-6 text-center" role="alert">
      <SetupHero botId={botId} hue={hue} platform="telegram" state="error" />
      <Heading title={t("messaging.telegram.failedTitle")}>
        {setup.failure ? t(`messaging.telegram.failure.${setup.failure}`) : null}
      </Heading>
      <div className="mt-8 grid w-full gap-2">
        <Button
          variant="primary"
          size="lg"
          data-again
          onClick={() => void setups.startTelegram(name)}
        >
          {t("messaging.telegram.again")}
        </Button>
        <Button size="lg" onClick={setups.cancelTelegram}>
          {t("messaging.goBack")}
        </Button>
      </div>
    </div>
  );
}
