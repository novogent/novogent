import type { Bot } from "@novogent/api/schemas/bots";
import { stagedInput, type StagedFile } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { DEFAULT_BOT_HUE, hueForBot } from "@novogent/tokens";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { Composer, type ComposerHandle, type SendWay } from "@/components/chat/composer";
import { ConnectionsItem, useConnectionsNote } from "@/components/chat/composer-tools";
import { welcomeFirst } from "@/components/onboarding/gate";
import { RosterBody } from "@/components/roster/body";
import { ListFilter } from "@/components/roster/list-filter";
import { PaletteButton } from "@/components/palette/button";
import { HermesRepairLink } from "@/components/settings/hermes-offline";
import { Suggestion } from "@/components/roster/suggestion";
import { useToday } from "@/components/roster/today";
import { TodayWork } from "@/components/roster/today-work";
import { WaitingTile } from "@/components/roster/waiting";
import { MenuButton } from "@/components/shell/menu-button";
import { NewMenu } from "@/components/shell/new-menu";
import { useShell } from "@/components/shell/shell-context";
import { TitleSpace } from "@/components/shell/title-bar";
import { UpdateButton } from "@/components/update/button";
import { DictationButton } from "@/components/voice/dictation";
import { useScrolled } from "@/lib/use-scrolled";
import { client } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/")({
  component: HomeScreen,
  // A fresh installation opens on the welcome; a slow Hermes never holds the home (the gate waits
  // briefly). A loader, not beforeLoad, so the check runs while the home's code loads.
  loader: async ({ context }) => {
    if (await welcomeFirst(context.queryClient)) throw redirect({ to: "/welcome", replace: true });
  },
});

/**
 * The home: on phones the date over the large title, today's work, the All, Working and Waiting
 * filters and the roster's card, with search behind the bar's button; a Bot that waits says so on
 * its row, and For you lists them all. From 900 px the roster lives in the sidebar and this pane
 * gives the main Bot work and shows who waits.
 */
function HomeScreen() {
  const { wide } = useShell();
  return wide ? <WidePane /> : <PhoneHome />;
}

function PhoneHome() {
  const { t } = useTranslation();
  const scrolled = useScrolled(56);
  const today = useToday();

  return (
    <div className="mx-auto min-h-pane max-w-160 bg-bg pb-[max(24px,env(safe-area-inset-bottom))]">
      <header
        data-scrolled={scrolled || undefined}
        className="sticky top-(--ng-page-top) z-20 scroll-edge"
      >
        <div className="relative flex h-13 items-center justify-between gap-2 px-4">
          <MenuButton />
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-x-16 text-center text-body font-medium transition-[opacity,translate] duration-300 ease-out",
              scrolled ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0",
            )}
          >
            {t("bots.title")}
          </span>
          <div className="flex flex-none items-center gap-2">
            <UpdateButton size="lg" />
            <PaletteButton size="lg" />
            <NewMenu />
          </div>
        </div>
      </header>

      <main>
        <p className="px-5 pt-2 text-footnote text-ink-2">{today}</p>
        <h1 className="px-5 pb-4 font-heading text-large">{t("bots.title")}</h1>
        <TodayWork density="roomy" />
        <ListFilter density="roomy" />
        <RosterBody density="roomy" />
        <Suggestion density="roomy" />
      </main>
    </div>
  );
}

/**
 * The wide home, as the desktop board draws it: the main Bot over a composer that gives it work to
 * hand out, and the first Bots waiting for the person. Without a Bot, or while Hermes cannot be
 * reached, a calm pane says so instead.
 */
function WidePane() {
  const { t } = useTranslation();
  const { roster } = useShell();
  const main = roster.rows.find((row) => row.bot.isDefault) ?? roster.rows[0];
  const problem =
    roster.status === "offline" || roster.status === "unreachable" ? roster.status : null;
  // The list beside it shows bones while the roster comes; the pane stays empty meanwhile.
  if (roster.status === "loading" && !main) return <main aria-busy className="h-pane" />;
  if (problem || !main) return <CalmPane problem={problem} />;
  const name = main.bot.name;

  return (
    <main className="relative flex min-h-pane flex-col items-center justify-center gap-7 px-10 py-12">
      <TitleSpace />
      <div className="flex flex-col items-center gap-3 text-center">
        <BotFace botId={main.id} hue={hueForBot(main.bot)} size={88} state={main.face} />
        <h1 className="font-heading text-large text-balance">
          {t("roster.pane.keepsTrack", { name })}
        </h1>
        <p className="max-w-100 text-balance text-subhead text-ink-2 compact:text-title">
          {t("roster.pane.giveWork", { name })}
        </p>
      </div>
      <HomeComposer bot={main.bot} />
      <WaitingTiles />
    </main>
  );
}

/** The main Bot's composer on the home: what is sent there opens its chat, where the reply comes. */
function HomeComposer({ bot }: { bot: Bot }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const composer = useRef<ComposerHandle>(null);
  const [draft, setDraft] = useState("");
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const connections = useConnectionsNote(bot.id);
  const at = { botId: bot.id, topic: null };

  const submit = (text: string, files: StagedFile[], how?: SendWay) => {
    const trimmed = text.trim();
    setDraft("");
    const sent =
      how === "background"
        ? client.bots.background({ ...at, text: trimmed, ...stagedInput(files) })
        : client.bots.send({ ...at, text: trimmed, ...stagedInput(files) });
    sent.then(
      () => void navigate({ to: "/bots/$botId", params: { botId: bot.id } }),
      () => {
        setDraft(text);
        toast.error(t("chat.sendFailed"));
      },
    );
  };

  return (
    <div className="w-full max-w-150">
      <Composer
        ref={composer}
        layout="stacked"
        botName={bot.name}
        placeholder={t("roster.pane.placeholder", { name: bot.name })}
        draft={draft}
        onDraft={setDraft}
        busy={false}
        working={false}
        editing={false}
        onStopEditing={() => undefined}
        upload={(file) => client.bots.upload({ ...at, file })}
        onSubmit={submit}
        onStop={() => undefined}
        {...(connections
          ? {
              addItems: <ConnectionsItem botId={bot.id} label={connections.label} />,
              addDot: connections.waiting,
            }
          : {})}
        accessory={
          <DictationButton
            botId={bot.id}
            topic={null}
            onText={(text) => {
              const before = draftRef.current.trimEnd();
              composer.current?.setText(before ? `${before} ${text}` : text);
            }}
          />
        }
      />
    </div>
  );
}

/** The first three Bots waiting for the person, with the way to everything that waits. */
function WaitingTiles() {
  const { t } = useTranslation();
  const { roster } = useShell();
  if (roster.waiting.length === 0) return null;
  return (
    <section aria-labelledby="home-waiting" className="flex w-full max-w-150 flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 id="home-waiting" className="font-heading text-title">
          {t("roster.pane.waiting")}
        </h2>
        <Link to="/waiting" className="text-footnote text-ink-2 hover:text-ink">
          {t("roster.pane.openForYou")}
        </Link>
      </div>
      <ul className="grid grid-cols-3 gap-2.5">
        {roster.waiting.slice(0, 3).map((card) => (
          <li key={card.bot.id} className="grid min-w-0">
            <WaitingTile card={card} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The home's pane without a Bot to give work to: no Bot yet, or Hermes out of reach. */
function CalmPane({ problem }: { problem: "offline" | "unreachable" | null }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  return (
    <main className="relative flex h-pane flex-col items-center justify-center px-8 pb-[8vh] text-center">
      <TitleSpace />
      <BotFace
        botId="novogent"
        hue={DEFAULT_BOT_HUE}
        size={88}
        state={problem ? "offline" : "idle"}
      />
      <h1 className="mt-9 text-title text-balance">
        {t(
          problem === "offline"
            ? "roster.state.offlineTitle"
            : problem === "unreachable"
              ? "roster.state.unreachableTitle"
              : "roster.pane.title",
        )}
      </h1>
      <p className="mt-1.5 max-w-80 text-balance text-subhead text-ink-2">
        {t(
          problem === "offline"
            ? "roster.state.offlineText"
            : problem === "unreachable"
              ? "roster.state.unreachableText"
              : "roster.pane.text",
        )}
      </p>
      {problem === "unreachable" ? (
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <Button onClick={roster.retry}>{t("common.retry")}</Button>
          <HermesRepairLink />
        </div>
      ) : problem ? null : (
        <Link to="/bots/new" className={cn(buttonVariants(), "mt-7")}>
          <Plus className="-ms-1" strokeWidth={2} aria-hidden />
          {t("bots.newBot")}
        </Link>
      )}
    </main>
  );
}
