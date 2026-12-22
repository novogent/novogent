import type {
  MemoryChange,
  MemoryServiceStatus,
  MemoryTally,
  TeamLearningChoice,
} from "@novogent/api/schemas/memory";
import { dateFormat, startOfToday } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { ORPCError } from "@orpc/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Brain, Link2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ChoiceList } from "@/components/choice-list";
import { LearnedFacts, useChangeWords } from "@/components/memory/learned-facts";
import { LinkedSpaces } from "@/components/memory/linked-spaces";
import { MemoryHost } from "@/components/memory/memory-host";
import { MemoryModels, ModelConnection } from "@/components/memory/memory-models";
import { useKeeperDraft, useKeptNote } from "@/components/memory/turning-on";
import { useMemoryService } from "@/components/memory/use-memory-service";
import { useRosterWords } from "@/components/roster/words";
import { LinkRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { SettingsPage } from "@/components/settings/settings-page";
import { EmptyState, Loaded } from "@/components/states";
import { authClient } from "@/lib/auth-client";
import { useBotNames } from "@/lib/use-bot-names";
import { client, orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/settings/memory")({
  component: MemoryScreen,
});

/** How much a message recalls, as three plain choices inside the server's token range. */
const RECALL = { less: 600, standard: 1200, more: 2400 } as const;
type Recall = keyof typeof RECALL;
const recallOf = (tokens: number): Recall =>
  tokens <= 900 ? "less" : tokens <= 1800 ? "standard" : "more";

const TEAM_LEARNING: readonly TeamLearningChoice[] = ["off", "nearest", "every"];

/**
 * The company's memory (ADR-026): the superadmin picks the models Honcho works with, has Novogent
 * set Honcho up on this computer or connects one it runs, picks how much each message recalls and
 * can turn memory off again; everyone sees what Bots remember about them.
 */
function MemoryScreen() {
  const { t } = useTranslation();
  const service = useMemoryService();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const session = authClient.useSession();
  const admin = access.data?.superadmin === true;
  const me = session.data?.user.id;

  return (
    <SettingsPage title={t("memory.setup.title")} intro={t("memory.setup.intro")}>
      <Loaded query={service} failed={t("memory.learned.loadFailed")}>
        {(service) =>
          service.on ? (
            <>
              <MemoryOn admin={admin} />
              {admin ? <MemoryModels /> : null}
              {admin ? <OutsideConnection /> : null}
              {admin ? <LinkedSpaces /> : null}
              {me ? (
                <LearnedFacts
                  memory={`person:${me}`}
                  kind="person"
                  heading={t("memory.learned.title.you")}
                />
              ) : null}
            </>
          ) : admin ? (
            <>
              <div className="space-y-1">
                <p className="text-body font-semibold">{t("memory.setup.off")}</p>
                <p className="text-subhead text-pretty text-ink-2">{t("memory.setup.offBody")}</p>
                <p className="text-subhead text-pretty text-ink-2">{t("memory.setup.offSteps")}</p>
              </div>
              <MemoryModels />
              <MemoryHost />
              <OwnHoncho saved={service} />
            </>
          ) : (
            <EmptyState>{t("memory.setup.offNotAdmin")}</EmptyState>
          )
        }
      </Loaded>
    </SettingsPage>
  );
}

/**
 * Memory on a Honcho the company runs itself: the model address and key it is given, and the
 * company and private workspaces with their scoped keys. Open from the start where Novogent cannot
 * run Honcho, or when memory was on with such a Honcho before.
 */
function OwnHoncho({ saved }: { saved: MemoryServiceStatus }) {
  const { t } = useTranslation();
  const host = useQuery({ ...orpc.memory.host.queryOptions(), meta: { ownErrorState: true } });
  const open =
    host.data?.blocked === "notInstalled" ||
    host.data?.blocked === "unsupported" ||
    (saved.url !== null && host.data?.installed === false);
  return (
    <details className="space-y-5" id="memory-own-honcho" open={open || undefined}>
      <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-4 text-footnote font-semibold text-ink-2 select-none hover:text-ink">
        {t("memory.setup.ownHoncho")}
      </summary>
      <div className="space-y-6 pt-2">
        <ModelConnection />
        <TurnOn saved={saved} />
      </div>
    </details>
  );
}

/** The model address and key for a Honcho Novogent did not set up on this computer. */
function OutsideConnection() {
  const host = useQuery({ ...orpc.memory.host.queryOptions(), meta: { ownErrorState: true } });
  return host.data && !host.data.installed ? <ModelConnection /> : null;
}

function MemoryOn({ admin }: { admin: boolean }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const service = useMemoryService();
  const botName = useBotNames();
  const keptNote = useKeptNote();
  const [turningOff, setTurningOff] = useState(false);
  const [recall, setRecall] = useState<Recall | null>(null);
  const [teamLearning, setTeamLearning] = useState<TeamLearningChoice | null>(null);
  const data = service.data;
  if (!data) return null;
  const since = data.connectedAt
    ? dateFormat(i18n.language, { dateStyle: "medium" }).format(data.connectedAt)
    : null;
  const keeper = data.memoryBot;

  const changeRecall = async (next: Recall) => {
    setRecall(next);
    try {
      await client.memory.setRecall({ recallTokens: RECALL[next] });
      await queryClient.invalidateQueries({ queryKey: orpc.memory.service.key() });
    } catch {
      toast.error(t("memory.setup.recallFailed"));
    }
    setRecall(null);
  };

  const changeTeamLearning = async (next: TeamLearningChoice) => {
    setTeamLearning(next);
    try {
      const saved = await client.memory.setTeamLearning({ teamLearning: next });
      queryClient.setQueryData(orpc.memory.service.queryKey(), (old) =>
        old ? { ...old, teamLearning: saved.teamLearning } : old,
      );
    } catch {
      toast.error(t("memory.setup.teamLearningFailed"));
    }
    setTeamLearning(null);
  };

  const turnOff = async () => {
    setTurningOff(true);
    try {
      const { failed } = await client.memory.disconnect();
      toast(t("memory.setup.turnedOff"));
      keptNote(failed);
      await queryClient.invalidateQueries({ queryKey: orpc.memory.key() });
    } catch {
      toast.error(t("memory.setup.turnOffFailed"));
    }
    setTurningOff(false);
  };

  return (
    <>
      <ListGroup>
        <Row
          id="memory-status"
          icon={
            <Tile>
              <Brain />
            </Tile>
          }
          title={t("memory.setup.on")}
          wrap
          subtitle={since ? t("memory.setup.since", { date: since }) : undefined}
        />
        {admin && data.url ? (
          <Row
            icon={
              <Tile>
                <Link2 />
              </Tile>
            }
            title={t("memory.setup.address")}
            wrap
            subtitle={<span className="[overflow-wrap:anywhere]">{data.url}</span>}
          />
        ) : null}
        {keeper ? (
          <LinkRow
            to="/bots/$botId"
            params={{ botId: keeper }}
            icon={
              <Tile>
                <Brain />
              </Tile>
            }
            title={t("memory.setup.keeper")}
            subtitle={t("memory.setup.keeperBody", { name: botName(keeper) })}
          />
        ) : null}
      </ListGroup>
      <Holdings />
      {admin ? (
        <section aria-labelledby="memory-recall" className="space-y-2">
          <h2 id="memory-recall" className="px-4 text-footnote font-semibold text-ink-2">
            {t("memory.setup.recall")}
          </h2>
          <Segmented<Recall>
            legend={t("memory.setup.recall")}
            value={recall ?? recallOf(data.recallTokens)}
            onChange={(next) => void changeRecall(next)}
            options={(Object.keys(RECALL) as Recall[]).map((value) => {
              const name = t(`memory.setup.recallChoice.${value}`);
              return { value, name, label: name };
            })}
          />
          <p className="px-4 text-footnote text-pretty text-ink-2">
            {t("memory.setup.recallNote")}
          </p>
        </section>
      ) : null}
      {admin ? (
        <div id="memory-team-learning" className="space-y-2">
          <ChoiceList<TeamLearningChoice>
            legend={t("memory.setup.teamLearning")}
            value={teamLearning ?? data.teamLearning}
            onChange={(next) => void changeTeamLearning(next)}
            options={TEAM_LEARNING.map((value) => ({
              value,
              label: t(`memory.setup.teamLearningChoice.${value}`),
              hint: t(`memory.setup.teamLearningHint.${value}`),
            }))}
          />
          <p className="px-4 text-footnote text-pretty text-ink-2">
            {t("memory.setup.teamLearningNote")}
          </p>
        </div>
      ) : null}
      {admin ? (
        <div id="memory-turn-off" className="space-y-2">
          <Button variant="quietDanger" size="lg" busy={turningOff} onClick={() => void turnOff()}>
            {turningOff ? t("memory.setup.turningOff") : t("memory.setup.turnOff")}
          </Button>
          <p className="px-4 text-footnote text-pretty text-ink-2">
            {t("memory.setup.turnOffNote")}
          </p>
        </div>
      ) : null}
    </>
  );
}

/**
 * What memory holds for the company, its teams, its people and its Bots, and how it changed today.
 * A figure the server could not take (the Bots' while Hermes cannot list them) is left out.
 */
function Holdings() {
  const { t } = useTranslation();
  const since = startOfToday(Date.now());
  const summary = useQuery({
    ...orpc.memory.summary.queryOptions({ input: { since } }),
    meta: { ownErrorState: true },
  });
  const unreachable =
    summary.error instanceof ORPCError && summary.error.code === "SERVICE_UNAVAILABLE";
  const tally = (members: "teamCount" | "personCount" | "botCount", of: MemoryTally | null) =>
    of
      ? `${t(`memory.setup.holds.${members}`, { count: of.members })} · ${t("memory.setup.holds.notes", { count: of.notes })}`
      : undefined;
  return (
    <Loaded
      query={summary}
      rows={4}
      failed={unreachable ? t("memory.learned.unreachable") : t("memory.learned.loadFailed")}
    >
      {({ notes, changes }) => (
        <>
          <ListGroup title={t("memory.setup.holds.title")}>
            <LinkRow
              to="/company/memory"
              title={t("memory.setup.holds.company")}
              detail={t("memory.setup.holds.notes", { count: notes.company })}
            />
            <LinkRow
              to="/company/memory"
              title={t("memory.setup.holds.teams")}
              detail={tally("teamCount", notes.teams)}
            />
            <Row
              title={t("memory.setup.holds.people")}
              detail={tally("personCount", notes.people)}
            />
            <LinkRow
              to="/bots"
              title={t("memory.setup.holds.bots")}
              detail={tally("botCount", notes.bots)}
            />
          </ListGroup>
          <ListGroup title={t("memory.setup.changes.title")}>
            <Row
              title={
                changes.today > 0
                  ? t("memory.setup.changes.today", { count: changes.today })
                  : t("memory.setup.changes.none")
              }
              subtitle={changes.latest ? <LatestChange change={changes.latest} /> : undefined}
            />
          </ListGroup>
        </>
      )}
    </Loaded>
  );
}

/** The latest change on one line: who did what to which note, then when, which never truncates. */
function LatestChange({ change }: { change: MemoryChange }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const { who, what } = useChangeWords()(change);
  const when = words.time(change.at, Date.now());
  return (
    <span className="flex min-w-0 gap-1">
      <span className="min-w-0 truncate">
        {t(`memory.setup.changes.latest.${what}`, {
          who,
          text: change.after ?? change.before ?? "",
        })}
      </span>
      <span className="shrink-0 tabular-nums">· {when}</span>
    </span>
  );
}

type Problem = "keyRefused" | "notReachable" | "ownAddress" | "conflict" | "failed" | null;

function TurnOn({ saved }: { saved: MemoryServiceStatus }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const keptNote = useKeptNote();
  const keeper = useKeeperDraft();
  const [url, setUrl] = useState(saved.url ?? "");
  const [companyWorkspace, setCompanyWorkspace] = useState(saved.spaces?.company?.workspace ?? "");
  const [companyKey, setCompanyKey] = useState("");
  const [privateWorkspace, setPrivateWorkspace] = useState(saved.spaces?.private?.workspace ?? "");
  const [privateKey, setPrivateKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  const sameUrl = saved.url !== null && url.trim().replace(/\/+$/, "") === saved.url;
  const companyKept =
    sameUrl &&
    saved.spaces?.company?.workspace === companyWorkspace.trim() &&
    saved.spaces?.company?.keySaved === true;
  const privateKept =
    sameUrl &&
    saved.spaces?.private?.workspace === privateWorkspace.trim() &&
    saved.spaces?.private?.keySaved === true;
  const ready =
    url.trim().length > 0 &&
    companyWorkspace.trim().length > 0 &&
    privateWorkspace.trim().length > 0 &&
    companyWorkspace.trim() !== privateWorkspace.trim() &&
    (companyKey.trim().length > 0 || companyKept) &&
    (privateKey.trim().length > 0 || privateKept) &&
    !busy;

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    setProblem(null);
    try {
      const { failed } = await client.memory.connect({
        url: url.trim(),
        company: {
          workspace: companyWorkspace.trim(),
          ...(companyKey.trim() ? { key: companyKey.trim() } : {}),
        },
        private: {
          workspace: privateWorkspace.trim(),
          ...(privateKey.trim() ? { key: privateKey.trim() } : {}),
        },
        keeper: keeper(),
      });
      setCompanyKey("");
      setPrivateKey("");
      toast.success(t("memory.setup.turnedOn"), { description: t("memory.setup.turnedOnBody") });
      keptNote(failed);
      await queryClient.invalidateQueries();
    } catch (error) {
      setProblem(
        error instanceof ORPCError && error.code === "MEMORY_KEY_REFUSED"
          ? "keyRefused"
          : error instanceof ORPCError && error.code === "MEMORY_SPACE_CONFLICT"
            ? "conflict"
            : error instanceof ORPCError && error.code === "MEMORY_NOT_REACHABLE"
              ? "notReachable"
              : error instanceof ORPCError && error.code === "MEMORY_OWN_ADDRESS"
                ? "ownAddress"
                : "failed",
      );
    }
    setBusy(false);
  };

  return (
    <form
      id="memory-turn-on"
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <h2 className="px-4 text-footnote font-semibold text-ink-2">{t("memory.setup.connect")}</h2>
      <Field
        label={t("memory.setup.address")}
        hint={t("memory.setup.addressHint")}
        error={
          problem === "notReachable"
            ? t("memory.setup.notReachable")
            : problem === "ownAddress"
              ? t("memory.setup.ownAddress")
              : null
        }
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            type="url"
            inputMode="url"
            autoComplete="url"
            spellCheck={false}
            value={url}
            maxLength={500}
            onChange={(event) => {
              setUrl(event.target.value);
              setProblem(null);
            }}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Field
        label={t("memory.setup.companyWorkspace")}
        hint={t("memory.setup.companyWorkspaceHint")}
        error={problem === "conflict" ? t("memory.setup.conflict") : null}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            autoComplete="off"
            spellCheck={false}
            value={companyWorkspace}
            maxLength={500}
            onChange={(event) => {
              setCompanyWorkspace(event.target.value);
              setProblem(null);
            }}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Field
        label={t("memory.setup.companyKey")}
        hint={companyKept ? t("memory.setup.keyKept") : t("memory.setup.keyHint")}
        error={problem === "keyRefused" ? t("memory.setup.keyRefused") : null}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={companyKey}
            maxLength={4000}
            onChange={(event) => {
              setCompanyKey(event.target.value);
              setProblem(null);
            }}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Field
        label={t("memory.setup.privateWorkspace")}
        hint={t("memory.setup.privateWorkspaceHint")}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            autoComplete="off"
            spellCheck={false}
            value={privateWorkspace}
            maxLength={500}
            onChange={(event) => {
              setPrivateWorkspace(event.target.value);
              setProblem(null);
            }}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Field
        label={t("memory.setup.privateKey")}
        hint={privateKept ? t("memory.setup.keyKept") : t("memory.setup.keyHint")}
        error={problem === "keyRefused" ? t("memory.setup.keyRefused") : null}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={privateKey}
            maxLength={4000}
            onChange={(event) => {
              setPrivateKey(event.target.value);
              setProblem(null);
            }}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      {problem === "failed" ? (
        <p role="alert" className="px-4 text-footnote text-danger">
          {t("memory.setup.failed")}
        </p>
      ) : null}
      <Button variant="primary" size="lg" type="submit" disabled={!ready} busy={busy}>
        {busy ? t("memory.setup.turningOn") : t("memory.setup.turnOn")}
      </Button>
    </form>
  );
}
