import type { MemoryChange, MemoryServiceStatus } from "@novogent/api/schemas/memory";
import {
  useAccessStatus,
  useLatestChangeText,
  useMemoryHoldings,
  useMemoryHostState,
  useMemorySettings,
  useMemoryTurnOn,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field, Input } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { createFileRoute } from "@tanstack/react-router";
import { Brain, Link2 } from "lucide-react";
import { toast } from "sonner";

import { ChoiceList } from "@/components/choice-list";
import { LearnedFacts } from "@/components/memory/learned-facts";
import { LinkedSpaces } from "@/components/memory/linked-spaces";
import { MemoryHost } from "@/components/memory/memory-host";
import { MemoryModels, ModelConnection } from "@/components/memory/memory-models";
import { useKeptNote } from "@/components/memory/turning-on";
import { useMemoryService } from "@/components/memory/use-memory-service";
import { useRosterWords } from "@/components/roster/words";
import { LinkRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { SettingsPage } from "@/components/settings/settings-page";
import { EmptyState, Loaded } from "@/components/states";
import { authClient } from "@/lib/auth-client";
import { useBotNames } from "@/lib/use-bot-names";

export const Route = createFileRoute("/_auth/settings/memory")({
  component: MemoryScreen,
});

/**
 * The company's memory (ADR-026): the superadmin picks the models Honcho works with, has Novogent
 * set Honcho up on this computer or connects one it runs, picks how much each message recalls and
 * can turn memory off again; everyone sees what Bots remember about them.
 */
function MemoryScreen() {
  const { t } = useTranslation();
  const service = useMemoryService();
  const { owner: admin } = useAccessStatus();
  const session = authClient.useSession();
  const me = session.data?.user.id;

  return (
    <SettingsPage title={t("memory.setup.title")} intro={t("memory.setup.intro")}>
      <Loaded query={service} failed={t("memory.learned.loadFailed")}>
        {(service) =>
          service.on ? (
            <>
              <MemoryOn data={service} admin={admin} />
              {admin ? <MemoryModels /> : null}
              {admin ? <OutsideConnection saved={service} /> : null}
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
  const { ownFirst: open } = useMemoryHostState(saved);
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
function OutsideConnection({ saved }: { saved: MemoryServiceStatus }) {
  return useMemoryHostState(saved).outside ? <ModelConnection /> : null;
}

function MemoryOn({ data, admin }: { data: MemoryServiceStatus; admin: boolean }) {
  const { t } = useTranslation();
  const botName = useBotNames();
  const settings = useMemorySettings(data, useKeptNote());
  const { recall, teamLearning, turningOff } = settings;
  const keeper = data.memoryBot;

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
          subtitle={settings.since}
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
          <Segmented
            legend={t("memory.setup.recall")}
            value={recall.value}
            onChange={recall.set}
            options={recall.options.map((each) => ({ ...each, name: each.label }))}
          />
          <p className="px-4 text-footnote text-pretty text-ink-2">
            {t("memory.setup.recallNote")}
          </p>
        </section>
      ) : null}
      {admin ? (
        <div id="memory-team-learning" className="space-y-2">
          <ChoiceList
            legend={t("memory.setup.teamLearning")}
            value={teamLearning.value}
            onChange={teamLearning.set}
            options={teamLearning.options}
          />
          <p className="px-4 text-footnote text-pretty text-ink-2">
            {t("memory.setup.teamLearningNote")}
          </p>
        </div>
      ) : null}
      {admin ? (
        <div id="memory-turn-off" className="space-y-2">
          <Button variant="quietDanger" size="lg" busy={turningOff} onClick={settings.turnOff}>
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
  const { summary, failed, tally, today } = useMemoryHoldings();
  return (
    <Loaded query={summary} rows={4} failed={failed}>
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
              title={today(changes.today)}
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
  const words = useRosterWords();
  const text = useLatestChangeText(useBotNames())(change);
  const when = words.time(change.at, Date.now());
  return (
    <span className="flex min-w-0 gap-1">
      <span className="min-w-0 truncate">{text}</span>
      <span className="shrink-0 tabular-nums">· {when}</span>
    </span>
  );
}

function TurnOn({ saved }: { saved: MemoryServiceStatus }) {
  const { t } = useTranslation();
  const form = useMemoryTurnOn(saved, {
    keptNote: useKeptNote(),
    turnedOn: () =>
      void toast.success(t("memory.setup.turnedOn"), {
        description: t("memory.setup.turnedOnBody"),
      }),
  });
  const { fields, set, busy } = form;

  return (
    <form
      id="memory-turn-on"
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        form.submit();
      }}
    >
      <h2 className="px-4 text-footnote font-semibold text-ink-2">{t("memory.setup.connect")}</h2>
      <Field
        label={t("memory.setup.address")}
        hint={t("memory.setup.addressHint")}
        error={form.addressProblem}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            type="url"
            inputMode="url"
            autoComplete="url"
            spellCheck={false}
            value={fields.url}
            maxLength={500}
            onChange={(event) => set("url", event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Field
        label={t("memory.setup.companyWorkspace")}
        hint={t("memory.setup.companyWorkspaceHint")}
        error={form.workspaceProblem}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            autoComplete="off"
            spellCheck={false}
            value={fields.companyWorkspace}
            maxLength={500}
            onChange={(event) => set("companyWorkspace", event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Field
        label={t("memory.setup.companyKey")}
        hint={form.companyKeyHint}
        error={form.keyProblem}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={fields.companyKey}
            maxLength={4000}
            onChange={(event) => set("companyKey", event.target.value)}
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
            value={fields.privateWorkspace}
            maxLength={500}
            onChange={(event) => set("privateWorkspace", event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      <Field
        label={t("memory.setup.privateKey")}
        hint={form.privateKeyHint}
        error={form.keyProblem}
      >
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={fields.privateKey}
            maxLength={4000}
            onChange={(event) => set("privateKey", event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          />
        )}
      </Field>
      {form.failure ? (
        <p role="alert" className="px-4 text-footnote text-danger">
          {form.failure}
        </p>
      ) : null}
      <Button variant="primary" size="lg" type="submit" disabled={!form.ready} busy={busy}>
        {busy ? t("memory.setup.turningOn") : t("memory.setup.turnOn")}
      </Button>
    </form>
  );
}
