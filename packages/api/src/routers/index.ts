import type { RouterClient } from "@orpc/server";

import { publicProcedure } from "../index";
import { accessRouter } from "./access";
import { botAccessRouter } from "./bot-access";
import { backupsRouter } from "./backups";
import { actionsRouter } from "./actions";
import { abilitiesRouter } from "./abilities";
import { appsRouter } from "./apps";
import { botsRouter } from "./bots";
import { capabilitiesRouter } from "./capabilities";
import { carryOnRouter } from "./carry-on";
import { channelChatsRouter } from "./channel-chats";
import { checkpointsRouter } from "./checkpoints";
import { connectionsRouter } from "./connections";
import { invitationsRouter } from "./invitations";
import { peopleRouter } from "./people";
import { memoryRouter } from "./memory";
import { passwordsRouter } from "./passwords";
import { devicesRouter } from "./devices";
import { documentsRouter } from "./documents";
import { draftsRouter } from "./drafts";
import { putOffRouter } from "./put-off";
import { pinsRouter } from "./pins";
import { plansRouter } from "./plans";
import { rosterRouter } from "./roster";
import { sharedRouter } from "./shared";
import { routinesRouter } from "./routines";
import { accountsRouter } from "./accounts";
import { localModelsRouter } from "./local-models";
import { cardsRouter } from "./cards";
import { lookoutRouter } from "./lookout";
import { settingsRouter } from "./settings";
import { templatesRouter } from "./templates";
import { transferRouter } from "./transfer";
import { trashRouter } from "./trash";
import { filesRouter } from "./files";
import { fileVersionsRouter } from "./file-versions";
import { botAdminRouter } from "./bot-admin";
import { modelsRouter } from "./models";
import { setupRouter } from "./setup";
import { messagingRouter } from "./messaging";
import { computerRouter } from "./computer";
import { notificationsRouter } from "./notifications";
import { voiceRouter } from "./voice";
import { groupsRouter } from "./groups";
import { hermesSettingsRouter } from "./hermes-settings";
import { companyRouter } from "./company";
import { budgetRouter } from "./budget";
import { dataRouter } from "./data";
import { goalsRouter } from "./goals";
import { organizationRouter } from "./organization";
import { hubRouter } from "./hub";
import { boardRouter } from "./board";
import { colleaguesRouter } from "./colleagues";
import { remindersRouter } from "./reminders";
import { waitsRouter } from "./waits";
import { followingRouter } from "./following";
import { cardChoicesRouter } from "./card-choices";
import { workKindsRouter } from "./work-kinds";
import { workPlansRouter } from "./work-plans";
import { laterRouter } from "./later";
import { mailRouter } from "./mail";
import { meetingsRouter } from "./meetings";
import { savedRouter } from "./saved-messages";
import { reportsRouter } from "./reports";
import { liveRouter } from "./live";
import { topicsRouter } from "./topics";
import { remoteAccessRouter } from "./remote-access";
import { offersRouter } from "./offers";
import { scansRouter } from "./scans";
import { seenRouter } from "./seen";
import { secretsRouter } from "./secrets";
import { bringOverRouter } from "./bring-over";
import { lessonsRouter } from "./lessons";
import { looksRouter } from "./looks";
import { routineOffersRouter } from "./routine-offers";
import { styleRouter } from "./style";
import { rulesRouter } from "./rules";
import { neverRulesRouter } from "./never-rules";
import { viewsRouter } from "./views";
import { pagesRouter } from "./pages";
import { repairsRouter } from "./repairs";
import { updatesRouter } from "./updates";
import { workspacesRouter } from "./workspaces";

const company = {
  access: accessRouter,
  botAccess: botAccessRouter,
  backups: backupsRouter,
  actions: actionsRouter,
  abilities: abilitiesRouter,
  apps: appsRouter,
  bots: botsRouter,
  topics: topicsRouter,
  trash: trashRouter,
  capabilities: capabilitiesRouter,
  checkpoints: checkpointsRouter,
  connections: connectionsRouter,
};
const team = {
  invitations: invitationsRouter,
  people: peopleRouter,
  memory: memoryRouter,
  passwords: passwordsRouter,
  pins: pinsRouter,
  drafts: draftsRouter,
  seen: seenRouter,
  roster: rosterRouter,
  routines: routinesRouter,
  data: dataRouter,
};
const day = {
  cards: cardsRouter,
  putOff: putOffRouter,
  reminders: remindersRouter,
  colleagues: colleaguesRouter,
  later: laterRouter,
  saved: savedRouter,
  carryOn: carryOnRouter,
  waits: waitsRouter,
  following: followingRouter,
  looks: looksRouter,
  style: styleRouter,
  routineOffers: routineOffersRouter,
  workPlans: workPlansRouter,
  workKinds: workKindsRouter,
  cardChoices: cardChoicesRouter,
  repairs: repairsRouter,
  lookout: lookoutRouter,
  templates: templatesRouter,
  plans: plansRouter,
};
const shared = {
  transfer: transferRouter,
  files: filesRouter,
  fileVersions: fileVersionsRouter,
  documents: documentsRouter,
  botAdmin: botAdminRouter,
  models: modelsRouter,
  setup: setupRouter,
  messaging: messagingRouter,
  mail: mailRouter,
  meetings: meetingsRouter,
  channelChats: channelChatsRouter,
  computer: computerRouter,
  devices: devicesRouter,
};
const work = {
  notifications: notificationsRouter,
  voice: voiceRouter,
  groups: groupsRouter,
  shared: sharedRouter,
  hermesSettings: hermesSettingsRouter,
  company: companyRouter,
  budget: budgetRouter,
  goals: goalsRouter,
  organization: organizationRouter,
  hub: hubRouter,
  board: boardRouter,
  reports: reportsRouter,
  live: liveRouter,
  remoteAccess: remoteAccessRouter,
  secrets: secretsRouter,
  scans: scansRouter,
  offers: offersRouter,
  bringOver: bringOverRouter,
  lessons: lessonsRouter,
  rules: rulesRouter,
  neverRules: neverRulesRouter,
  views: viewsRouter,
  pages: pagesRouter,
  healthCheck: publicProcedure.handler(() => {
    return "OK";
  }),
};
const installation = {
  workspaces: workspacesRouter,
  accounts: accountsRouter,
  localModels: localModelsRouter,
  settings: settingsRouter,
  updates: updatesRouter,
};

// Keep the declaration emitter from expanding every procedure in one type.
export type AppRouter = typeof company &
  typeof team &
  typeof day &
  typeof shared &
  typeof work &
  typeof installation;
export const appRouter: AppRouter = {
  ...company,
  ...team,
  ...day,
  ...shared,
  ...work,
  ...installation,
};
export type AppRouterClient = RouterClient<typeof appRouter>;
