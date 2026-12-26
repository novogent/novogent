import { acknowledged, publishCompany } from "./delivery";
import { unavailable } from "./callbacks";
import { activeBinding, BindingError } from "./bindings";
import type { RemoteHome } from "./remote";
import { followNewBots } from "./bots";
import { followDepartures } from "./departures";
import { discoverBots, directoryOf } from "./identity";

import type { Database } from "@novogent/db";
import { accounts, audio, company, type HermesHub } from "@novogent/hermes";

import type { ServerContext } from "../context";
import { keepBotFolders } from "./bot-folders";
import { budgetDesk, budgetHermes } from "./budget";
import { cardDesk } from "./cards";
import { executePlugin, openToolChannel, type PluginServices, type ToolChannel } from "./channel";
import { decisionDesk } from "./decisions";
import { workspaceFile, writePromptFile } from "./files";
import { followData } from "./data";
import { goalDesk } from "./goals";
import { neverFile, readNeverRules } from "./never-file";
import { followFinished } from "./finished-cards";
import { followOverdue } from "./overdue";
import { followPlans } from "./work-plans";
import { followTrash } from "./trash";
import { followQuietTopics } from "./quiet-topics";
import { organizationDesk, type OrganizationFile } from "./organization";
import { checkSendsFile, heldSendsFile, readPolicy, renderConduct, renderPolicy } from "./policy";
import { rewordReviews } from "./review-prompts";
import { colleagueDesk } from "./colleagues";
import { reminderDesk } from "./reminders";
import { waitDesk } from "../waits/start";
import { followGroupPosts } from "../routines/group-posts";
import { followRoutineReports } from "./routine-reports";
import { followStandingWork } from "./standing-work";
import type { TurnMoment } from "./turn";
import { keepWorkPlace, publishWorkPlace } from "./work-place";
import { followMemoryNames } from "../memory/names";
import { followMeetings } from "./meetings";
import { repairDesk } from "../waiting/start";

/** Hold callbacks until this connection has acknowledged the current policy and budget. */
export async function startCompanion(services: PluginServices, id: string, home: RemoteHome) {
  const { db, installations } = services.server;
  if (!installations) return;
  const ready = Promise.withResolvers<boolean>();
  await home.listen(async (call) => {
    if (!(await ready.promise)) return unavailable();
    const { bots } = await directoryOf(db).refresh(id, home, home.signal);
    const bot = bots.find(
      (item) => item.profile.name === call.target.name && item.proof === call.target.proof,
    );
    if (!bot || !(await installations.enrollment.admitted(id, home))) {
      return { ok: false, status: 403, error: "Unknown Bot on this installation." };
    }
    const session = call.session;
    const origin = {
      signal: home.signal,
      proof: async (at?: TurnMoment) => (session ? home.submission(bot, session, at) : null),
      verify: async () => {
        const binding = await activeBinding(db, bot.botId);
        if (binding.bindingId !== bot.bindingId) throw new BindingError("changed");
        home.signal.throwIfAborted();
      },
      files: async () => home.replyFiles(bot),
    };
    home.signal.throwIfAborted();
    return executePlugin(services, bot.botId, origin, call);
  });
  try {
    const preparing = { ...services.server, candidate: { id, home } };
    const before = await directoryOf(db).refresh(id, home, home.signal);
    await budgetDesk(services.server).prepare(
      budgetHermes(preparing),
      before.bots.map((bot) => bot.botId),
    );
    await publishCompany(preparing);
    const expected = new Set(before.bots.map((bot) => bot.bindingId));
    await installations.attachRemote(home, id, async (bots) => {
      if (bots.length !== expected.size || bots.some((bot) => !expected.has(bot.bindingId)))
        throw new BindingError("changed");
      if (!acknowledged(db, id, home)) throw new BindingError("unreachable");
      await installations.enrollment.admit(id, home);
    });
    ready.resolve(true);
  } finally {
    ready.resolve(false);
  }
}

/** The company layer while the server runs: the plugin's channel, once it is open. */
export interface CompanyLayer {
  channel(): ToolChannel | null;
  stop(): Promise<void>;
}

/**
 * Starts the company layer with the server: the plugin's channel to this server, and while it
 * holds the channel the operating policy, the company's goals, the directory of what each Bot
 * keeps and the working folder written where every Bot's new sessions read them, every Bot on the
 * company's know-how in that folder, with each Bot's
 * card ratings, the review routines' current instructions and, for a Bot without a choice of its own,
 * the stop once a Claude plan is used up, every Bot on the policy's approval mode, routines and
 * instructions naming the Bots' folders as they are, every Bot kept on the accounts connected in Novogent
 * rather than another program's login, and every Bot made outside Novogent given its plugin; the decision desk, which applies the deadlines
 * that passed while the server was away; the budget desk, which reads spend and keeps the stops;
 * the look at what was deleted, which goes for good once it can no longer be restored, and at
 * topics nobody wrote in for 30 days, which go to the archive;
 * the look at every routine's newest run, which gives what went wrong to the Bot that answers for it;
 * the look at the data the company relies on, whose keeper gets what is out of date or new, and at
 * goals and cards that went quiet;
 * the card desk, which shows postponed cards again when their time comes; the reminder desk, which
 * tells each person of the messages they asked to be reminded of; the colleague desk, which reminds
 * whoever still owes a colleague an answer and tells the author when all are in; the wait desk, which goes on with
 * a chat once what its Bot waits for happened; and the watch that stops
 * work whose person may no longer give it. A Hermes that cannot be
 * reached leaves the channel closed; the plugin's tools then tell the Bot the server cannot be
 * reached. `takeChannel` takes the channel from a server already holding it (a test stack).
 */
export function startCompany(
  // The rest of the server's context lets the decision desk run a call an owner allowed just before
  // a restart; without `trustedOrigins` it waits for the first request that brings one.
  options: Partial<ServerContext> & {
    db: Database;
    hermes: (botId?: string) => Promise<HermesHub>;
    port: number;
    takeChannel?: boolean;
    log: (line: string) => void;
  },
): CompanyLayer {
  let channel: ToolChannel | null = null;
  const desk = decisionDesk(options, { log: options.log });
  const startingDecisions = desk.start().catch((error: unknown) => {
    options.log(`company: decisions did not start (${String(error)})`);
  });
  const budgets = budgetDesk(options, { log: options.log });
  const startingBudgets = budgets.start().catch((error: unknown) => {
    options.log(`company: budgets did not start (${String(error)})`);
  });
  const organization = organizationDesk(options, { log: options.log });
  // A team budget covers the chart as it stands, so a changed reporting line applies at once.
  const chartWatch = organization.subscribe(() => void budgets.applyNow());
  const cards = cardDesk(options);
  const goals = goalDesk(options, { log: options.log });
  const stopStanding = followStandingWork(options, options.log);
  const stopNames = followMemoryNames(options, options.log);
  const refresh = () => {
    void publishCompany(options).catch(() =>
      options.log("company: could not refresh Hermes instructions"),
    );
  };
  const releases = [
    organization.subscribe(refresh),
    goals.subscribe(refresh),
    cards.subscribe(refresh),
  ];
  const startingCards = cards.start().catch((error: unknown) => {
    options.log(`company: cards did not start (${String(error)})`);
  });
  const reminders = reminderDesk(options.db);
  const startingReminders = reminders.start().catch((error: unknown) => {
    options.log(`company: reminders did not start (${String(error)})`);
  });
  const colleagues = colleagueDesk(options.db);
  const startingColleagues = colleagues.start().catch((error: unknown) => {
    options.log(`company: requests to colleagues did not start (${String(error)})`);
  });
  const waits = waitDesk(options);
  waits.start();
  const stopMeetings = followMeetings(options, options.log);
  const opening = (async () => {
    try {
      const hub = await options.hermes();
      const newBots = followNewBots(options, hub, { log: options.log });
      const lookForDepartures = followDepartures(options, options.log);
      const lookAtTrash = followTrash(options, options.log);
      const lookAtTopics = followQuietTopics(options, options.log);
      const lookAtRoutines = followRoutineReports(options, options.log);
      const postToGroups = followGroupPosts(options, options.log);
      const waiting = repairDesk(options);
      const lookAtData = followData(options, options.log);
      const lookForOverdue = followOverdue(options, options.log);
      const lookForFinished = followFinished(options, options.log);
      const lookAtPlans = followPlans(options, options.log);
      const writePrompts = async () => {
        const { policy } = await readPolicy(options.db);
        await writePromptFile(hub, "operating-policy.md", renderPolicy(policy));
        await writePromptFile(hub, "conduct.md", renderConduct(policy));
        await writePromptFile(hub, "held-sends.json", heldSendsFile(policy));
        await writePromptFile(hub, "check-sends.json", checkSendsFile(policy));
        await writePromptFile(hub, "never.json", neverFile(await readNeverRules(options.db)));
        if (await publishWorkPlace(options.db, hub))
          options.log(
            "company: the rule that Bots work only on their own computer also stands for another installation on this Hermes, and was left in place",
          );
        // Goals change only through the holding server, so a Bot Chat's prompt is current.
        await writePromptFile(hub, "goals.md", await goals.rendered());
        await cards.publishRatings();
        for (const [name, content] of Object.entries(await organization.promptFiles()))
          if (content !== null) await writePromptFile(hub, name as OrganizationFile, content);
        // Each Bot saves its files under bots/<botId>/ there, by absolute path in every session.
        const members = await discoverBots(hub);
        await writePromptFile(hub, "workspace.json", workspaceFile(hub.workspace, members));
        await publishCompany(options);
        await company
          .keepCompanySkills(
            hub,
            members.find(({ botId }) => botId === policy.reviewBot)?.profile.name ?? null,
          )
          .then(
            (unreached) => {
              if (unreached.length > 0) {
                options.log(`company: no company know-how for ${unreached.join(", ")}`);
              }
            },
            (error: unknown) => options.log(`company: no company know-how (${String(error)})`),
          );
        // The review routines are synced only when the review Bot changes, so a reworded
        // instruction reaches the routines already set up here.
        await rewordReviews(options).catch((error: unknown) => {
          options.log(`company: the review routines were not reworded (${String(error)})`);
        });
        // A Bot made outside Novogent, or before this default, would go on into paid extra usage.
        await accounts.keepPlanStops(hub).then(
          (unreached) => {
            if (unreached.length > 0) {
              options.log(`company: no plan stop default for ${unreached.join(", ")}`);
            }
          },
          (error: unknown) => options.log(`company: no plan stop default (${String(error)})`),
        );
        // Hermes would otherwise run a Bot on a login it found from another program.
        await accounts.keepOwnLogins(hub).then(
          (unreached) => {
            if (unreached.length > 0) {
              options.log(`company: other programs' logins still open to ${unreached.join(", ")}`);
            }
          },
          (error: unknown) => options.log(`company: other programs' logins (${String(error)})`),
        );
        // A Bot made outside Novogent, or before this default, would still get Hermes's suggestions.
        await company.keepNoHermesSuggestions(hub).then(
          (unreached) => {
            if (unreached.length > 0) {
              options.log(`company: Hermes's suggestions still on for ${unreached.join(", ")}`);
            }
          },
          (error: unknown) => options.log(`company: Hermes's suggestions (${String(error)})`),
        );
        // A Bot made outside Novogent reads 60 characters of each skill's description.
        await company.keepWideSkillIndex(hub).then(
          (unreached) => {
            if (unreached.length > 0) {
              options.log(`company: short list of skills for ${unreached.join(", ")}`);
            }
          },
          (error: unknown) => options.log(`company: short list of skills (${String(error)})`),
        );
        // Before the guide, which only a Bot with the plugin can read.
        await newBots.start().catch((error: unknown) => {
          options.log(`company: no look for Bots made outside Novogent (${String(error)})`);
        });
        // A Bot that had the plugin before the server saw it was never given the policy's approval
        // mode, and Hermes's own refuses every command and script of a routine that needs a yes.
        await company.setEveryApprovalMode(hub, policy.approvalMode).then(
          (unreached) => {
            if (unreached.length > 0) {
              options.log(`company: the approval mode did not reach ${unreached.join(", ")}`);
            }
          },
          (error: unknown) => options.log(`company: the approval mode (${String(error)})`),
        );
        await keepBotFolders(options, hub, members).catch((error: unknown) => {
          options.log(`company: routines may name Bots' earlier folders (${String(error)})`);
        });
        // A Bot brought in outside Novogent would work without knowing how Novogent works.
        await company.keepEveryGuide(hub).then(
          (unreached) => {
            if (unreached.length > 0) {
              options.log(`company: no guide in the sessions of ${unreached.join(", ")}`);
            }
          },
          (error: unknown) => options.log(`company: no guide in sessions (${String(error)})`),
        );
        // Hermes ships English for hearing and an English-only voice; a company speaks more.
        await audio.keepManyLanguagesEverywhere(hub).then(
          (unreached) => {
            if (unreached.length > 0) {
              options.log(`company: one language only for ${unreached.join(", ")}`);
            }
          },
          (error: unknown) => options.log(`company: one language only (${String(error)})`),
        );
      };
      channel = await openToolChannel(hub, {
        port: options.port,
        take: options.takeChannel,
        onHold: writePrompts,
        whileHeld: async () => {
          if (await keepWorkPlace(options.db, hub))
            options.log("company: Hermes had lost the rule on where Bots work, and has it again");
          await newBots.look();
          await lookForDepartures();
          await lookAtTrash().catch((error: unknown) => {
            options.log(`company: what was deleted was not looked at (${String(error)})`);
          });
          // It wakes one Bot after another, so nothing below waits for it.
          void lookAtTopics().catch((error: unknown) => {
            options.log(`company: quiet topics were not looked at (${String(error)})`);
          });
          await waiting.look().catch((error: unknown) => {
            options.log(`company: what waits was not looked at (${String(error)})`);
          });
          await lookAtRoutines();
          await postToGroups();
          await lookAtData();
          await lookForOverdue();
          await lookForFinished();
          await lookAtPlans();
        },
        log: options.log,
      });
    } catch (error) {
      options.log(`company: the Bots' channel did not open (${String(error)})`);
    }
  })();
  return {
    channel: () => channel,
    async stop() {
      await Promise.all([
        opening,
        startingDecisions,
        startingBudgets,
        startingCards,
        startingReminders,
        startingColleagues,
      ]);
      stopNames();
      await stopStanding();
      desk.stop();
      chartWatch();
      for (const release of releases) release();
      budgets.stop();
      cards.stop();
      reminders.stop();
      colleagues.stop();
      stopMeetings();
      await waits.stop();
      await channel?.close();
    },
  };
}
