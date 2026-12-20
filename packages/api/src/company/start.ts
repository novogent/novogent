import { resolve } from "node:path";

import type { Database } from "@novogent/db";
import { accounts, audio, company, routines, type HermesHub } from "@novogent/hermes";

import { budgetDesk } from "./budget";
import { cardDesk } from "./cards";
import { openToolChannel, type ToolChannel } from "./channel";
import { decisionDesk } from "./decisions";
import { writePromptFile } from "./files";
import { goalDesk } from "./goals";
import { organizationDesk, type OrganizationFile } from "./organization";
import { heldSendsFile, readPolicy, renderConduct, renderPolicy } from "./policy";
import { rewordReviews } from "./reports";

/** What `workspace.json` holds: the working folder's absolute path, or null without one. */
const workspaceFile = (root: string | undefined): string =>
  `${JSON.stringify({ root: root ? resolve(root) : null })}\n`;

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
 * the stop once a Claude plan is used up, and every Bot kept on the accounts connected in Novogent
 * rather than another program's login; the decision desk, which applies the deadlines
 * that passed while the server was away; the budget desk, which reads spend and keeps the stops;
 * and the card desk, which shows postponed cards again when their time comes. A Hermes that cannot be
 * reached leaves the channel closed; the plugin's tools then tell the Bot the server cannot be
 * reached. `takeChannel` takes the channel from a server already holding it (a test stack).
 */
export function startCompany(options: {
  db: Database;
  hermes: () => Promise<HermesHub>;
  port: number;
  takeChannel?: boolean;
  log: (line: string) => void;
}): CompanyLayer {
  let channel: ToolChannel | null = null;
  const desk = decisionDesk(options.db, options.hermes, { log: options.log });
  void desk.start().catch((error: unknown) => {
    options.log(`company: decisions did not start (${String(error)})`);
  });
  const budgets = budgetDesk(options.db, options.hermes, { log: options.log });
  void budgets.start().catch((error: unknown) => {
    options.log(`company: budgets did not start (${String(error)})`);
  });
  const organization = organizationDesk(options.db, options.hermes, { log: options.log });
  // A team budget covers the chart as it stands, so a changed reporting line applies at once.
  const chartWatch = organization.subscribe(() => void budgets.applyNow());
  const cards = cardDesk(options.db, options.hermes);
  void cards.start().catch((error: unknown) => {
    options.log(`company: cards did not start (${String(error)})`);
  });
  const opening = (async () => {
    try {
      const hub = await options.hermes();
      const writePrompts = async () => {
        const { policy } = await readPolicy(options.db);
        await writePromptFile(hub, "operating-policy.md", renderPolicy(policy));
        await writePromptFile(hub, "conduct.md", renderConduct(policy));
        await writePromptFile(hub, "held-sends.json", heldSendsFile(policy));
        // Goals change only through the holding server, so a Bot Chat's prompt is current.
        const goals = await goalDesk(options.db, options.hermes, { log: options.log }).rendered();
        await writePromptFile(hub, "goals.md", goals);
        await cards.publishRatings();
        for (const [name, content] of Object.entries(await organization.promptFiles()))
          if (content !== null) await writePromptFile(hub, name as OrganizationFile, content);
        // Each Bot saves its files under bots/<profile>/ there, by absolute path in every session.
        await writePromptFile(hub, "workspace.json", workspaceFile(hub.workspace));
        await company.keepCompanySkills(hub, policy.reviewBot).then(
          (unreached) => {
            if (unreached.length > 0) {
              options.log(`company: no company know-how for ${unreached.join(", ")}`);
            }
          },
          (error: unknown) => options.log(`company: no company know-how (${String(error)})`),
        );
        // The review routines are synced only when the review Bot changes, so a reworded
        // instruction reaches the routines already set up here.
        await rewordReviews(new routines.HermesRoutines(hub.api)).catch((error: unknown) => {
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
        // A Bot made outside Novogent, or before this default, would pay for suggestions unseen.
        await company.keepNoPromptSuggestions(hub).then(
          (unreached) => {
            if (unreached.length > 0) {
              options.log(`company: prompt suggestions still on for ${unreached.join(", ")}`);
            }
          },
          (error: unknown) => options.log(`company: prompt suggestions (${String(error)})`),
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
        log: options.log,
      });
    } catch (error) {
      options.log(`company: the Bots' channel did not open (${String(error)})`);
    }
  })();
  return {
    channel: () => channel,
    async stop() {
      desk.stop();
      chartWatch();
      budgets.stop();
      cards.stop();
      await opening;
      await channel?.close();
    },
  };
}
