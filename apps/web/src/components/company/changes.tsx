import {
  BOT_RIGHTS,
  CHAT_REACH,
  POLICY_FIELDS,
  type AuditEntry,
  type AuditSubject,
  type PolicyField,
} from "@novogent/api/schemas/company";
import { writtenOut } from "@novogent/api/schemas/written-out";
import { keepsLine, memberOf, platformName, readableName } from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { History, ScrollText } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { useSettingWords } from "@/components/bot-page/settings/known";
import { useMoney } from "@/components/company/budget";
import { useGoalNumber } from "@/components/company/goals";
import { rereadHandedOver } from "@/components/company/organization";
import { PersonMark } from "@/components/person-mark";
import { useRosterWords } from "@/components/roster/words";
import { useShell } from "@/components/shell/shell-context";
import { useBotNames } from "@/lib/use-bot-names";
import { client, orpc } from "@/utils/orpc";

const isPolicyField = (field: string): field is PolicyField =>
  (POLICY_FIELDS as readonly string[]).includes(field);

/** The most of a Hermes setting's value a change's line shows. */
const SETTING_CHARS = 60;

/** The words of a change in the log: the sentence that says who changed what, and its values. */
export function useChangeLines() {
  const { t, i18n } = useTranslation();
  const botName = useBotNames();
  const money = useMoney();
  const number = useGoalNumber();
  const settingWords = useSettingWords();
  // The rail keeps this list warm; a removed app keeps its name.
  const apps = useQuery(orpc.apps.list.queryOptions());
  const appTitle = (name: string) => apps.data?.find((app) => app.name === name)?.title ?? name;

  /** A member a change names: a person by the name the entry carries, a Bot by the roster's. */
  const memberName = (entry: Extract<AuditEntry, { names: unknown }>, key: string) => {
    const parts = memberOf(key);
    if (parts?.kind === "bot") return botName(parts.ref);
    return entry.names[key] ?? t("company.changes.someone");
  };
  /** A Hermes setting's value in a line: on or off, empty, a list joined, a long text cut short. */
  const settingValue = (value: unknown): string => {
    if (value === true) return t("company.changes.settingOn");
    if (value === false) return t("company.changes.settingOff");
    const items = Array.isArray(value) ? value : [value];
    if (items.every((item) => item === null || item === undefined || item === ""))
      return t("company.changes.settingEmpty");
    const text = joinList(
      items.map((item) => (typeof item === "object" ? JSON.stringify(item) : String(item))),
      i18n.language,
    );
    return text.length > SETTING_CHARS ? `${text.slice(0, SETTING_CHARS - 1)}…` : text;
  };
  const title = (entry: AuditEntry) => {
    const name =
      entry.actor.kind === "system"
        ? t("company.changes.server")
        : (entry.actor.name ?? t("company.changes.someone"));
    if (entry.subject === "policy")
      return entry.undoes
        ? t("company.changes.policyUndo", { name })
        : t("company.changes.policy", { name });
    if (entry.subject === "goal") {
      const goal = (entry.after ?? entry.before)?.title ?? "";
      if (entry.undoes) return t("company.changes.goalUndo", { name, goal });
      if (!entry.before) return t("company.changes.goalCreated", { name, goal });
      return entry.after?.archived && !entry.before.archived
        ? t("company.changes.goalArchived", { name, goal })
        : t("company.changes.goal", { name, goal });
    }
    if (entry.subject === "project") {
      const project = (entry.after ?? entry.before)?.title ?? "";
      if (entry.undoes) return t("company.changes.projectUndo", { name, project });
      if (!entry.before) return t("company.changes.projectCreated", { name, project });
      return entry.after?.archived && !entry.before.archived
        ? t("company.changes.projectArchived", { name, project })
        : t("company.changes.project", { name, project });
    }
    if (entry.subject === "owner") {
      const owner = entry.person ?? t("company.changes.someone");
      if (entry.undoes) return t("company.changes.ownerUndo", { name, owner });
      return entry.after?.owner
        ? t("company.changes.owner", { name, owner })
        : t("company.changes.ownerRemoved", { name, owner });
    }
    if (entry.subject === "botAccess") {
      const names = {
        name,
        person: entry.person ?? t("company.changes.someone"),
        bot: botName(entry.botId),
      };
      if (entry.undoes) return t("company.changes.accessUndo", names);
      return Object.values(entry.after).some(Boolean)
        ? t("company.changes.access", names)
        : t("company.changes.accessRemoved", names);
    }
    if (entry.subject === "botLink") {
      const names = { name, from: botName(entry.from), to: botName(entry.to) };
      if (entry.undoes) return t("company.changes.linkUndo", names);
      return entry.allowed
        ? t("company.changes.link", names)
        : t("company.changes.linkRemoved", names);
    }
    if (entry.subject === "restoredAccess")
      return entry.undoes
        ? t("company.changes.restoredUndo", { name, count: entry.people })
        : t("company.changes.restored", { count: entry.people });
    if (entry.subject === "restoredSenders") return t("company.changes.restoredSenders");
    if (entry.subject === "answer") {
      const names = { name, bot: botName(entry.botId) };
      if (entry.kind === "value") return t("company.changes.answerValue", names);
      return t(
        entry.undoes ? "company.changes.answerStepUndo" : "company.changes.answerStep",
        names,
      );
    }
    if (entry.subject === "botReach")
      return t(entry.undoes ? "company.changes.reachUndo" : "company.changes.reach", {
        name,
        bot: botName(entry.botId),
      });
    if (entry.subject === "sharedConversation") {
      if (entry.left !== null)
        return t("company.changes.sharedLeft", {
          name,
          person: entry.left || t("company.changes.someone"),
        });
      if (entry.joined)
        return t("company.changes.sharedJoined", {
          name,
          people:
            new Intl.ListFormat(i18n.language).format(entry.joined) || t("company.changes.someone"),
        });
      if (entry.otherBots) return t("company.changes.sharedBots", { name });
      return t(`company.changes.sharedOpened.${entry.kind}`, { name });
    }
    if (entry.subject === "view") {
      const view = (entry.after ?? entry.before)?.title ?? entry.name;
      if (entry.undoes) return t("company.changes.viewUndo", { name, view });
      if (!entry.before) return t("company.changes.viewCreated", { name, view });
      return entry.after
        ? t("company.changes.view", { name, view })
        : t("company.changes.viewRemoved", { name, view });
    }
    if (entry.subject === "rule") {
      const rule = entry.title;
      if (entry.undoes) return t("company.changes.ruleUndo", { name, rule });
      if (entry.kind === "created") return t("company.changes.ruleCreated", { name, rule });
      return entry.kind === "removed"
        ? t("company.changes.ruleRemoved", { name, rule })
        : t("company.changes.rule", { name, rule });
    }
    if (entry.subject === "app") {
      const app = (entry.after ?? entry.before)?.title ?? entry.name;
      if (entry.undoes) return t("company.changes.appUndo", { name, app });
      if (!entry.before) return t("company.changes.appCreated", { name, app });
      return entry.after
        ? t("company.changes.app", { name, app })
        : t("company.changes.appRemoved", { name, app });
    }
    if (entry.subject === "appAudience") {
      const app = appTitle(entry.app);
      if (entry.undoes) return t("company.changes.appAudienceUndo", { name, app });
      if (entry.everyone) return t("company.changes.appAudienceEveryone", { name, app });
      return t("company.changes.appAudience", { name, app });
    }
    if (entry.subject === "appAskLimits")
      return t(`company.changes.appAskLimits${entry.undoes ? "Undo" : ""}`, {
        name,
        app: appTitle(entry.app),
      });
    if (entry.subject === "appRecord") {
      return t(`company.changes.appRecord.${entry.undoes ? "undo" : entry.kind}`, {
        name,
        collection: entry.collection,
        app: appTitle(entry.app),
      });
    }
    if (entry.subject === "appUpload")
      return t(`company.changes.appUpload.${entry.undoes ? "undo" : entry.kind}`, {
        name,
        collection: entry.collection,
        app: appTitle(entry.app),
      });
    if (entry.subject === "instructions") {
      const bot = botName(entry.botId);
      const what =
        entry.parts.length > 1
          ? "told"
          : entry.parts[0] === "answerStyle"
            ? "answerStyle"
            : "instructions";
      return t(`company.changes.${what}${entry.undoes ? "Undo" : ""}`, { name, bot });
    }
    if (entry.subject === "skill") {
      const skill = readableName(entry.skill);
      const what = entry.undoes ? "undo" : entry.kind;
      return entry.botId === null
        ? t(`company.changes.companySkill.${what}`, { name, skill })
        : t(`company.changes.botSkill.${what}`, { name, skill, bot: botName(entry.botId) });
    }
    if (entry.subject === "hermesSetting") {
      const bot = botName(entry.botId);
      const setting = settingWords.logged(entry.key)?.name;
      if (setting)
        return entry.undoes
          ? t("company.changes.botSettingUndo", { name, bot, setting })
          : t("company.changes.botSetting", { name, bot, setting });
      return entry.undoes
        ? t("company.changes.hermesSettingUndo", { name, bot, key: entry.key })
        : t("company.changes.hermesSetting", { name, bot, key: entry.key });
    }
    if (entry.subject === "workPlace")
      return t(
        entry.after === "one"
          ? "company.changes.ownComputerOn"
          : entry.after === "workspace"
            ? "company.changes.ownComputerWorkspace"
            : "company.changes.ownComputerOff",
        { name },
      );
    if (entry.subject === "personComputer")
      return t(`company.changes.personComputer.${entry.kind}`, { name, bot: botName(entry.botId) });
    if (entry.subject === "novogentUpdate") {
      const { change } = entry;
      if (change.kind === "automatic")
        return t(`company.changes.novogentUpdate.automatic${change.on ? "On" : "Off"}`, { name });
      return t(`company.changes.novogentUpdate.${change.kind}`, {
        name,
        version: change.version,
        from: "from" in change ? change.from : "",
      });
    }
    if (entry.subject === "channelOwner") {
      const names = {
        name,
        id: writtenOut(entry.userId),
        bot: botName(entry.botId),
        platform: platformName(entry.platform),
      };
      if (entry.undoes) return t("company.changes.channelOwnerUndo", names);
      if (entry.before.named === entry.after.named)
        return entry.after.account
          ? t("company.changes.channelAccount", names)
          : t("company.changes.channelAccountRemoved", names);
      return entry.after.named
        ? t("company.changes.channelOwner", names)
        : t("company.changes.channelOwnerRemoved", names);
    }
    if (entry.subject === "handover") {
      const from = memberName(entry, entry.from);
      const to = memberName(entry, entry.to);
      return entry.undoes
        ? t("company.changes.handoverUndo", { name, from, to })
        : t("company.changes.handover", { name, from, to });
    }
    if (entry.subject === "member") {
      const member = memberName(entry, entry.member);
      return entry.undoes
        ? t("company.changes.memberUndo", { name, member })
        : t("company.changes.member", { name, member });
    }
    if (entry.team !== null) {
      const team = memberName(entry, entry.team);
      return entry.undoes
        ? t("company.changes.teamBudgetUndo", { name, team })
        : t("company.changes.teamBudget", { name, team });
    }
    if (entry.botId === null)
      return entry.undoes
        ? t("company.changes.budgetUndo", { name })
        : t("company.changes.budget", { name });
    const bot = botName(entry.botId);
    return entry.undoes
      ? t("company.changes.botBudgetUndo", { name, bot })
      : t("company.changes.botBudget", { name, bot });
  };
  const detail = (entry: AuditEntry) => {
    if (entry.subject === "goal")
      return entry.after
        ? t("company.changes.goalValues", {
            target: number(entry.after.target),
            unit: entry.after.unit,
          })
        : "";
    if (
      entry.subject === "project" ||
      entry.subject === "owner" ||
      entry.subject === "channelOwner" ||
      entry.subject === "workPlace" ||
      entry.subject === "personComputer" ||
      entry.subject === "novogentUpdate" ||
      entry.subject === "instructions" ||
      entry.subject === "skill" ||
      entry.subject === "view" ||
      entry.subject === "app" ||
      entry.subject === "appRecord" ||
      entry.subject === "appUpload" ||
      entry.subject === "botLink"
    )
      return "";
    if (entry.subject === "rule")
      return entry.team
        ? t("rules.scope.teamOf", { name: memberName(entry, entry.team) })
        : entry.bot
          ? t("rules.scope.onlyBot", { name: botName(entry.bot) })
          : t("rules.scope.company");
    if (entry.subject === "restoredAccess")
      return entry.undoes ? "" : t("company.changes.restoredDetail");
    if (entry.subject === "restoredSenders")
      return t("company.changes.restoredSendersDetail", {
        items: joinList(
          [
            ...entry.senders.map(({ profile, platform, userId }) =>
              t("company.changes.restoredSender", {
                platform: platformName(platform),
                id: userId,
                profile,
              }),
            ),
            ...entry.settings.map((setting) => t("company.changes.restoredSetting", setting)),
            ...entry.webhooks.map((name) => t("company.changes.restoredWebhook", { name })),
          ],
          i18n.language,
        ),
      });
    if (entry.subject === "answer") return entry.asked ?? "";
    if (entry.subject === "appAskLimits")
      return t("apps.asking.limitsAre", {
        person: money(entry.personCents),
        app: money(entry.appCents),
      });
    if (entry.subject === "appAudience")
      return entry.everyone ? "" : new Intl.ListFormat(i18n.language).format(entry.people);
    if (entry.subject === "sharedConversation")
      return [...entry.people, ...entry.botIds.map(botName)].join(" · ");
    if (entry.subject === "botAccess")
      return BOT_RIGHTS.filter((right) => entry.after[right])
        .map((right) => t(`company.access.rights.${right}`))
        .join(" · ");
    if (entry.subject === "botReach")
      return t("company.changes.reachValues", {
        parts:
          CHAT_REACH.filter((part) => entry.after[part])
            .map((part) => t(`company.access.reach.${part}`))
            .join(" · ") || t("company.access.reach.none"),
      });
    if (entry.subject === "hermesSetting") {
      const named = settingWords.logged(entry.key);
      return t("company.changes.hermesSettingValues", {
        before: named?.value(entry.before) ?? settingValue(entry.before),
        after: named?.value(entry.after) ?? settingValue(entry.after),
      });
    }
    if (entry.subject === "handover")
      return [
        entry.members > 0 ? t("company.changes.handoverMembers", { count: entry.members }) : null,
        entry.budget ? t("company.changes.handoverBudget") : null,
        entry.facts > 0 ? t("company.changes.handoverFacts", { count: entry.facts }) : null,
      ]
        .filter(Boolean)
        .join(" · ");
    if (entry.subject === "member") {
      const line = entry.after?.reportsTo ?? null;
      const keeps = entry.after?.keeps ?? null;
      return [
        entry.after?.title ?? null,
        line
          ? t("company.changes.memberReportsTo", { manager: memberName(entry, line) })
          : t("company.changes.memberReportsToNobody"),
        keeps ? t("company.changes.memberKeeps", { keeps: keepsLine(keeps) }) : null,
      ]
        .filter(Boolean)
        .join(" · ");
    }
    if (entry.subject === "budget")
      return entry.after
        ? t("company.changes.budgetValues", {
            limit: money(entry.after.limitCents),
            percent: entry.after.warnPercent,
          })
        : t("company.changes.budgetNone");
    return joinList(
      entry.fields.filter(isPolicyField).map((field) => t(`company.changes.fields.${field}`)),
      i18n.language,
    );
  };
  return { title, detail };
}

/**
 * Undoes a change of the log by its entry, as the superadmin: the value before it comes back and
 * every screen that shows what changed reads it again.
 */
export function useUndoChange() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => client.company.undo({ id }),
    onSuccess: (result) => {
      if (result.subject === "policy") {
        queryClient.setQueryData(orpc.company.policy.queryKey(), result.view);
        toast(t("company.changes.undoneToast"));
      } else if (result.subject === "budget") {
        void queryClient.invalidateQueries({ queryKey: orpc.budget.state.key() });
        toast(t("company.changes.undoneBudgetToast"));
      } else if (result.subject === "member") {
        void queryClient.invalidateQueries({ queryKey: orpc.organization.chart.key() });
        toast(t("company.changes.undoneMemberToast"));
      } else if (result.subject === "instructions") {
        void queryClient.invalidateQueries({ queryKey: orpc.botAdmin.get.key() });
        toast(t("company.changes.undoneInstructionsToast"));
      } else if (result.subject === "skill") {
        void queryClient.invalidateQueries({ queryKey: orpc.abilities.key() });
        toast(t("company.changes.undoneSkillToast"));
      } else if (result.subject === "hermesSetting") {
        void queryClient.invalidateQueries({ queryKey: orpc.hermesSettings.key() });
        // The rules of a messaging app are logged as settings.
        void queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
        toast(t("company.changes.undoneHermesSettingToast"));
      } else if (result.subject === "workPlace") {
        void queryClient.invalidateQueries({ queryKey: orpc.company.workPlace.key() });
        toast(t("company.changes.undoneOwnComputerToast"));
      } else if (result.subject === "channelOwner") {
        void queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
        toast(t("company.changes.undoneChannelOwnerToast"));
      } else if (result.subject === "handover") {
        rereadHandedOver(queryClient);
        toast(t("company.changes.undoneHandoverToast"), {
          description:
            result.left > 0
              ? t("company.changes.undoneHandoverLeft", { count: result.left })
              : undefined,
        });
      } else if (result.subject === "view") {
        void queryClient.invalidateQueries({ queryKey: orpc.views.key() });
        toast(t("company.changes.undoneViewToast"));
      } else if (result.subject === "rule") {
        void queryClient.invalidateQueries({ queryKey: orpc.rules.key() });
        toast(t("company.changes.undoneRuleToast"));
      } else if (
        result.subject === "app" ||
        result.subject === "appAudience" ||
        result.subject === "appAskLimits" ||
        result.subject === "appRecord" ||
        result.subject === "appUpload"
      ) {
        void queryClient.invalidateQueries({ queryKey: orpc.apps.key() });
        toast(t("company.changes.undoneAppToast"));
      } else if (result.subject === "restoredAccess") {
        void queryClient.invalidateQueries();
        toast(t("company.changes.undoneRestoredToast"));
      } else if (result.subject === "answer") {
        void queryClient.invalidateQueries();
        toast(t("company.changes.undoneAnswerToast"));
      } else if (result.subject === "botAccess" || result.subject === "botLink") {
        // The person looking may have lost or regained a Bot, which every screen can show.
        void queryClient.invalidateQueries();
        toast(t("company.changes.undoneAccessToast"));
      } else if (result.subject === "botReach") {
        void queryClient.invalidateQueries();
        toast(t("company.changes.undoneReachToast"));
      } else if (result.subject === "owner") {
        // Whoever the undo made a member again may be the person looking; every screen rereads.
        void queryClient.invalidateQueries();
        toast(t("company.changes.undoneOwnerToast"));
      } else {
        void queryClient.invalidateQueries({ queryKey: orpc.goals.state.key() });
        toast(t("company.changes.undoneGoalToast"));
      }
    },
    onError: (error) => {
      toast.error(
        error instanceof ORPCError && error.code === "NOT_UNDOABLE"
          ? t("company.changes.notLatest")
          : t("company.changes.undoFailed"),
      );
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() }),
  });
}

/** The latest changes of some kinds of record, newest first; only an owner reads them. */
export function useRecentChanges(subjects: readonly AuditSubject[], limit = RECENT) {
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  return useQuery({
    ...orpc.company.audit.queryOptions({ input: { limit, subjects: [...subjects] } }),
    enabled: access.data?.superadmin === true,
    meta: { ownErrorState: true },
  });
}

const RECENT = 5;

/** Who made a change: a person's initial, a Bot's face, or the server's mark. */
function ActorMark({ actor }: { actor: AuditEntry["actor"] }) {
  const { roster } = useShell();
  if (actor.kind === "bot" && actor.id) {
    const bot = roster.rows.find((row) => row.id === actor.id)?.bot;
    return (
      <span className="flex-none">
        <BotFace botId={actor.id} hue={bot ? hueForBot(bot) : undefined} size={32} />
      </span>
    );
  }
  if (actor.kind === "person")
    return (
      <PersonMark
        name={actor.name ?? ""}
        picture={null}
        className="size-8 flex-none bg-fill-2 text-footnote text-ink-2"
      />
    );
  return (
    <span className="flex size-8 flex-none items-center justify-center rounded-full bg-fill-2 text-ink-2">
      <ScrollText aria-hidden className="size-4" />
    </span>
  );
}

/**
 * A wide page's card of its latest changes (the policy's, the chart's): who changed what and when,
 * the latest one with its Undo for the superadmin, and the way to the whole change log. `lead`
 * is a line under the heading, such as how far the latest change reached.
 */
export function RecentChanges({
  id,
  title,
  link,
  subjects,
  lead,
  footLink = true,
}: {
  id: string;
  title: string;
  /** The words of the heading's link to the change log. */
  link: string;
  subjects: readonly AuditSubject[];
  lead?: ReactNode;
  /** Whether the card ends with a second, wider way to the change log under its list. */
  footLink?: boolean;
}) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const lines = useChangeLines();
  const changes = useRecentChanges(subjects);
  const undo = useUndoChange();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const canUndo = access.data?.superadmin === true;
  const entries = changes.data?.entries ?? [];
  const now = Date.now();
  if (!canUndo) return null;

  return (
    <section aria-labelledby={id} className="card px-2 pt-4 pb-2" data-recent-changes={id}>
      <div className="flex items-baseline justify-between gap-3 px-3">
        <h2 id={id} className="font-heading text-body compact:text-title">
          {title}
        </h2>
        <Link
          to="/settings/changes"
          className="text-footnote text-ink-2 hover:text-ink compact:text-subhead"
        >
          {link}
        </Link>
      </div>
      {lead ? (
        <p className="mx-3 mt-2 flex items-center gap-1.75 text-caption text-ink-2 compact:text-footnote">
          {lead}
        </p>
      ) : null}
      {changes.isError ? (
        <p className="mx-3 mt-2 text-caption text-ink-2 compact:text-footnote">
          {t("company.changes.loadError")}
        </p>
      ) : entries.length > 0 ? (
        <ol className="mt-1.5">
          {entries.map((entry, index) => {
            const sentence = lines.title(entry);
            const detail = lines.detail(entry);
            return (
              <li
                key={entry.id}
                id={`recent-${entry.id}`}
                className="flex min-h-14 items-center gap-3 rounded-2xl py-1.5 ps-3 pe-2"
              >
                <ActorMark actor={entry.actor} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-footnote text-pretty compact:text-subhead">{sentence}</span>
                  <span className="truncate text-caption text-ink-3 compact:text-footnote">
                    {[detail, words.time(entry.at, now)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {entry.undone ? (
                  <span className="flex-none text-caption text-ink-3 compact:text-footnote">
                    {t("company.changes.undone")}
                  </span>
                ) : index === 0 && entry.undoable && canUndo ? (
                  <Button
                    size="sm"
                    data-action="undo"
                    busy={undo.isPending && undo.variables === entry.id}
                    disabled={undo.isPending}
                    onClick={() => undo.mutate(entry.id)}
                    className="flex-none bg-fill-1"
                  >
                    {t("company.changes.undo")}
                    <span className="sr-only"> {sentence}</span>
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : changes.data ? (
        <p className="mx-3 mt-2 text-caption text-ink-2 compact:text-footnote">
          {t("company.changes.noneHere")}
        </p>
      ) : null}
      {footLink ? (
        <Link
          to="/settings/changes"
          className="mt-1 flex h-11 items-center gap-2.5 rounded-2xl px-3 text-footnote font-medium transition-colors hover:bg-fill-1 compact:text-subhead"
        >
          <History aria-hidden className="size-4.5 text-ink-2" />
          {t("company.policy.changes")}
        </Link>
      ) : null}
    </section>
  );
}
