import {
  BOT_RIGHTS,
  CHAT_REACH,
  POLICY_FIELDS,
  type AuditEntry,
  type AuditSubject,
  type PolicyField,
} from "@novogent/api/schemas/company";
import { PERMISSIONS } from "@novogent/api/schemas/people";
import { writtenOut } from "@novogent/api/schemas/written-out";
import { joinList, useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import {
  connectionName,
  keepsLine,
  memberOf,
  platformName,
  prettyModel,
  readableName,
} from "../index.ts";
import { useApi } from "./api.ts";
import type { NameOfBot } from "./decisions.ts";
import { useGoalWords } from "./goals.ts";
import { useNeverWords } from "./never-rules.ts";

const isPolicyField = (field: string): field is PolicyField =>
  (POLICY_FIELDS as readonly string[]).includes(field);

/** The most of a Hermes setting's value a change's line shows. */
const SETTING_CHARS = 60;

/** What the words of a change need from the screen that shows them. */
export interface ChangeWordParts {
  botName: NameOfBot;
  /** Cents as money. */
  money: (cents: number) => string;
  /** A goal's number. */
  number: (value: number) => string;
  /** A Bot's setting by its key: its name and values in words, or null for one with none. */
  setting: (key: string) => { name: string; value: (raw: unknown) => string | null } | null;
}

/** The words of a change in the log: the sentence that says who changed what, and its values. */
export function useChangeText({ botName, money, number, setting: known }: ChangeWordParts) {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const goalWords = useGoalWords();
  const neverWords = useNeverWords(botName);
  // The menu keeps this list warm; a removed app keeps its name.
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
    if (entry.subject === "autonomy") {
      const whose = entry.team
        ? t("company.autonomy.teamOf", { name: memberName(entry, entry.team) })
        : entry.botId
          ? botName(entry.botId)
          : null;
      const end = entry.undoes ? "Undo" : "";
      return whose
        ? t(`company.changes.autonomy${end}`, { name, whose })
        : t(`company.changes.autonomyCompany${end}`, { name });
    }
    if (entry.subject === "teamModel" || entry.subject === "teamPause") {
      const team = memberName(entry, entry.team);
      if (entry.subject === "teamModel")
        return t(entry.undoes ? "company.changes.teamModelUndo" : "company.changes.teamModel", {
          name,
          team,
        });
      return t(entry.paused ? "company.changes.teamPaused" : "company.changes.teamResumed", {
        name,
        team,
      });
    }
    if (entry.subject === "initiative")
      return t(entry.undoes ? "company.changes.initiativeUndo" : "company.changes.initiative", {
        name,
        bot: botName(entry.botId),
      });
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
    if (entry.subject === "workKind") {
      const kind = (entry.after ?? entry.before)?.title ?? "";
      if (entry.undoes) return t("work.kinds.changes.undone", { name, kind });
      if (!entry.before) return t("work.kinds.changes.created", { name, kind });
      return entry.after?.archived && !entry.before.archived
        ? t("work.kinds.changes.removed", { name, kind })
        : t("work.kinds.changes.changed", { name, kind });
    }
    if (entry.subject === "dataset") {
      const dataset = (entry.after ?? entry.before)?.title ?? "";
      if (entry.undoes) return t("company.changes.datasetUndo", { name, dataset });
      if (!entry.before) return t("company.changes.datasetCreated", { name, dataset });
      return entry.after?.archived && !entry.before.archived
        ? t("company.changes.datasetArchived", { name, dataset })
        : t("company.changes.dataset", { name, dataset });
    }
    if (entry.subject === "owner") {
      const owner = entry.person ?? t("company.changes.someone");
      if (entry.undoes) return t("company.changes.ownerUndo", { name, owner });
      return entry.after?.owner
        ? t("company.changes.owner", { name, owner })
        : t("company.changes.ownerRemoved", { name, owner });
    }
    if (entry.subject === "permissions") {
      const names = { name, person: entry.person ?? t("company.changes.someone") };
      return t(
        entry.undoes ? "company.changes.permissionsUndo" : "company.changes.permissions",
        names,
      );
    }
    if (entry.subject === "account") {
      const names = { name, person: entry.person ?? t("company.changes.someone") };
      return entry.open
        ? t("company.changes.accountOpened", names)
        : t("company.changes.accountClosed", names);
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
    if (entry.subject === "channelReader") {
      const names = {
        name,
        person: entry.person ?? t("company.changes.someone"),
        bot: botName(entry.botId),
      };
      if (entry.undoes) return t("company.changes.readerUndo", names);
      return entry.allowed
        ? t("company.changes.reader", names)
        : t("company.changes.readerRemoved", names);
    }
    if (entry.subject === "restoredAccess")
      return entry.undoes
        ? t("company.changes.restoredUndo", { name, count: entry.people })
        : t("company.changes.restored", { count: entry.people });
    if (entry.subject === "restoredSenders") return t("company.changes.restoredSenders");
    if (entry.subject === "routine") {
      const names = { name, routine: entry.name, bot: botName(entry.botId) };
      return entry.on
        ? t("company.changes.routineOn", names)
        : t("company.changes.routinePaused", { ...names, count: entry.times ?? 0 });
    }
    if (entry.subject === "planPrice")
      return t(entry.after ? "company.changes.planPrice" : "company.changes.planPriceGone", {
        name,
        service: (entry.after ?? entry.before)?.name ?? "",
      });
    if (entry.subject === "neverRule")
      return t(entry.added ? "company.changes.neverAdded" : "company.changes.neverGone", { name });
    if (entry.subject === "toolPrice") {
      const names = {
        name,
        service: connectionName(entry.connection),
        bot: botName(entry.botId),
      };
      return entry.undoes
        ? t("company.changes.toolPriceUndo", names)
        : t("company.changes.toolPrice", names);
    }
    if (entry.subject === "routineEdit") {
      const names = { name, routine: entry.name, bot: botName(entry.botId) };
      return entry.undoes
        ? t("company.changes.routineEditUndo", names)
        : t("company.changes.routineEdit", names);
    }
    if (entry.subject === "cardsArchived") {
      const count = entry.titles.length;
      return t(`company.changes.cardsArchived${entry.undoes ? "Undo" : ""}`, { name, count });
    }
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
    if (entry.subject === "groupNotes") return t("company.changes.groupNotes", { name });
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
      const [part = "soul"] = entry.parts;
      const what =
        entry.parts.length > 1
          ? entry.parts.includes("starters")
            ? "toldAndStarters"
            : "told"
          : part === "soul"
            ? "instructions"
            : part;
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
      const setting = known(entry.key)?.name;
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
    if (entry.subject === "limit") {
      if (entry.of === "starts")
        return entry.undoes
          ? t("company.changes.startsLimitUndo", { name })
          : t("company.changes.startsLimit", { name });
      const whose =
        entry.team !== null
          ? memberName(entry, entry.team)
          : entry.botId !== null
            ? botName(entry.botId)
            : null;
      if (whose === null)
        return entry.undoes
          ? t("company.changes.useLimitUndo", { name })
          : t("company.changes.useLimit", { name });
      const names = { name, whose };
      return entry.undoes
        ? t("company.changes.useLimitOfUndo", names)
        : t("company.changes.useLimitOf", names);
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
    if (entry.subject === "autonomy")
      return t(`company.autonomy.${entry.after.level ?? "inherit"}`);
    if (entry.subject === "teamModel")
      return entry.model ? prettyModel(entry.model) : t("company.changes.teamModelNone");
    if (entry.subject === "teamPause") return t("company.changes.teamPauseValues");
    if (entry.subject === "initiative")
      return joinList(
        entry.parts.map((part) => t(`company.changes.initiativeParts.${part}`)),
        i18n.language,
      );
    if (entry.subject === "goal")
      return entry.after
        ? [
            entry.after.kind
              ? goalWords.sentence(entry.after)
              : t("company.changes.goalValues", {
                  target: number(entry.after.target),
                  unit: entry.after.unit,
                }),
            entry.after.hand
              ? t("company.changes.goalHand", {
                  state: t(`company.goals.state.${entry.after.hand.state}`),
                  note: entry.after.hand.note,
                })
              : null,
          ]
            .filter(Boolean)
            .join(" · ")
        : "";
    if (
      entry.subject === "project" ||
      entry.subject === "workKind" ||
      entry.subject === "groupNotes" ||
      entry.subject === "dataset" ||
      entry.subject === "owner" ||
      entry.subject === "account" ||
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
      entry.subject === "routine" ||
      entry.subject === "botLink" ||
      entry.subject === "channelReader"
    )
      return "";
    if (entry.subject === "rule")
      return entry.team
        ? t("rules.scope.teamOf", { name: memberName(entry, entry.team) })
        : entry.bot
          ? t("rules.scope.onlyBot", { name: botName(entry.bot) })
          : t("rules.scope.company");
    if (entry.subject === "planPrice")
      return entry.after
        ? new Intl.NumberFormat(i18n.resolvedLanguage ?? i18n.language, {
            style: "currency",
            currency: entry.after.currency,
          }).format(entry.after.amount / 100)
        : null;
    if (entry.subject === "neverRule")
      return entry.rule && `${neverWords.sentence(entry.rule)} · ${neverWords.scope(entry.rule)}`;
    if (entry.subject === "toolPrice")
      return t("company.changes.toolPrices", { count: entry.tools });
    if (entry.subject === "cardsArchived") {
      const named = entry.titles.slice(0, 3);
      const rest = entry.titles.length - named.length;
      return joinList(
        rest > 0 ? [...named, t("company.changes.cardsMore", { count: rest })] : named,
        i18n.language,
      );
    }
    if (entry.subject === "routineEdit")
      return joinList(
        entry.fields.map((field) => t(`company.changes.routineFields.${field}`)),
        i18n.language,
      );
    if (entry.subject === "permissions")
      return (
        PERMISSIONS.filter((each) => entry.after[each])
          .map((each) => t(`people.permissions.${each}`))
          .join(" · ") || t("company.access.none")
      );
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
      const named = known(entry.key);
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
    if (entry.subject === "limit") {
      const { after } = entry;
      if (!after || after.amount === null) return t("company.changes.limitNone");
      const amount = number(after.amount + after.extra);
      return entry.of === "starts"
        ? t("company.changes.startsValues", { amount })
        : t(after.period === "week" ? "company.changes.useWeek" : "company.changes.useDay", {
            amount,
          });
    }
    return joinList(
      entry.fields.filter(isPolicyField).map((field) => t(`company.changes.fields.${field}`)),
      i18n.language,
    );
  };
  return { title, detail };
}

/**
 * Undoes a change of the log by its entry, as the superadmin: the value before it comes back and
 * every screen that shows what changed reads it again. `handedOver` does so for a team handed back
 * and says how many facts stayed behind.
 */
export function useUndoLogged(handedOver: (queryClient: QueryClient, left: number) => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => client.company.undo({ id }),
    onSuccess: (result) => {
      if (result.subject === "policy") {
        queryClient.setQueryData(orpc.company.policy.queryKey(), result.view);
        tell({ text: t("company.changes.undoneToast") });
      } else if (result.subject === "budget") {
        void queryClient.invalidateQueries({ queryKey: orpc.budget.state.key() });
        tell({ text: t("company.changes.undoneBudgetToast") });
      } else if (result.subject === "limit") {
        void queryClient.invalidateQueries({ queryKey: orpc.budget.limits.key() });
        tell({ text: t("company.changes.undoneLimitToast") });
      } else if (result.subject === "autonomy") {
        void queryClient.invalidateQueries({ queryKey: orpc.company.autonomy.key() });
        tell({ text: t("company.changes.undoneAutonomyToast") });
      } else if (result.subject === "teamModel") {
        void queryClient.invalidateQueries({ queryKey: orpc.models.key() });
        tell({ text: t("company.changes.undoneTeamModelToast") });
      } else if (result.subject === "teamPause") {
        void queryClient.invalidateQueries({ queryKey: orpc.budget.state.key() });
        tell({ text: t("company.changes.undoneTeamPauseToast") });
      } else if (result.subject === "initiative") {
        void queryClient.invalidateQueries({ queryKey: orpc.company.initiative.key() });
        tell({ text: t("company.changes.undoneInitiativeToast") });
      } else if (result.subject === "member") {
        void queryClient.invalidateQueries({ queryKey: orpc.organization.chart.key() });
        tell({ text: t("company.changes.undoneMemberToast") });
      } else if (result.subject === "instructions") {
        void queryClient.invalidateQueries({ queryKey: orpc.botAdmin.get.key() });
        void queryClient.invalidateQueries({ queryKey: orpc.bots.starters.key() });
        tell({ text: t("company.changes.undoneInstructionsToast") });
      } else if (result.subject === "skill") {
        void queryClient.invalidateQueries({ queryKey: orpc.abilities.key() });
        tell({ text: t("company.changes.undoneSkillToast") });
      } else if (result.subject === "hermesSetting") {
        void queryClient.invalidateQueries({ queryKey: orpc.hermesSettings.key() });
        void queryClient.invalidateQueries({ queryKey: orpc.settings.configIssues.key() });
        // The rules of a messaging app are logged as settings.
        void queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
        tell({ text: t("company.changes.undoneHermesSettingToast") });
      } else if (result.subject === "routine") {
        void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
        tell({ text: t("company.changes.undoneRoutineToast") });
      } else if (result.subject === "planPrice") {
        void queryClient.invalidateQueries({ queryKey: orpc.budget.plans.key() });
        tell({ text: t("company.changes.undonePlanPriceToast") });
      } else if (result.subject === "neverRule") {
        void queryClient.invalidateQueries({ queryKey: orpc.neverRules.key() });
        tell({ text: t("company.changes.undoneNeverToast") });
      } else if (result.subject === "toolPrice") {
        void queryClient.invalidateQueries({ queryKey: orpc.connections.prices.key() });
        tell({ text: t("company.changes.undoneToolPriceToast") });
      } else if (result.subject === "routineEdit") {
        void queryClient.invalidateQueries({ queryKey: orpc.routines.key() });
        tell({ text: t("company.changes.undoneRoutineEditToast") });
      } else if (result.subject === "cardsArchived") {
        void queryClient.invalidateQueries({ queryKey: orpc.board.key() });
        tell({
          text:
            result.left > 0
              ? t("company.changes.undoneCardsPartToast", { count: result.left })
              : t("company.changes.undoneCardsToast"),
        });
      } else if (result.subject === "workPlace") {
        void queryClient.invalidateQueries({ queryKey: orpc.company.workPlace.key() });
        tell({ text: t("company.changes.undoneOwnComputerToast") });
      } else if (result.subject === "channelOwner") {
        void queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
        tell({ text: t("company.changes.undoneChannelOwnerToast") });
      } else if (result.subject === "handover") {
        handedOver(queryClient, result.left);
      } else if (result.subject === "view") {
        void queryClient.invalidateQueries({ queryKey: orpc.views.key() });
        tell({ text: t("company.changes.undoneViewToast") });
      } else if (result.subject === "rule") {
        void queryClient.invalidateQueries({ queryKey: orpc.rules.key() });
        tell({ text: t("company.changes.undoneRuleToast") });
      } else if (
        result.subject === "app" ||
        result.subject === "appAudience" ||
        result.subject === "appAskLimits" ||
        result.subject === "appRecord" ||
        result.subject === "appUpload"
      ) {
        void queryClient.invalidateQueries({ queryKey: orpc.apps.key() });
        tell({ text: t("company.changes.undoneAppToast") });
      } else if (result.subject === "restoredAccess") {
        void queryClient.invalidateQueries();
        tell({ text: t("company.changes.undoneRestoredToast") });
      } else if (result.subject === "answer") {
        void queryClient.invalidateQueries();
        tell({ text: t("company.changes.undoneAnswerToast") });
      } else if (
        result.subject === "botAccess" ||
        result.subject === "botLink" ||
        result.subject === "channelReader"
      ) {
        // The person looking may have lost or regained a Bot, which every screen can show.
        void queryClient.invalidateQueries();
        tell({ text: t("company.changes.undoneAccessToast") });
      } else if (result.subject === "botReach") {
        void queryClient.invalidateQueries();
        tell({ text: t("company.changes.undoneReachToast") });
      } else if (result.subject === "permissions" || result.subject === "account") {
        void queryClient.invalidateQueries();
        tell({ text: t("company.changes.undonePersonToast") });
      } else if (result.subject === "owner") {
        // Whoever the undo made a member again may be the person looking; every screen rereads.
        void queryClient.invalidateQueries();
        tell({ text: t("company.changes.undoneOwnerToast") });
      } else if (result.subject === "workKind") {
        void queryClient.invalidateQueries({ queryKey: orpc.workKinds.key() });
        tell({ text: t("work.kinds.changes.undoneToast") });
      } else {
        void queryClient.invalidateQueries({ queryKey: orpc.goals.state.key() });
        tell({ text: t("company.changes.undoneGoalToast") });
      }
    },
    onError: (error) => {
      tell({
        tone: "error",
        text:
          error instanceof ORPCError && error.code === "NOT_UNDOABLE"
            ? t("company.changes.notLatest")
            : t("company.changes.undoFailed"),
      });
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() }),
  });
}

const RECENT = 5;

/** The latest changes of some kinds of record, newest first; only an owner reads them. */
export function useRecentChanges(subjects: readonly AuditSubject[], limit = RECENT) {
  const { orpc } = useApi();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  return useQuery({
    ...orpc.company.audit.queryOptions({ input: { limit, subjects: [...subjects] } }),
    enabled: access.data?.superadmin === true,
    meta: { ownErrorState: true },
  });
}
