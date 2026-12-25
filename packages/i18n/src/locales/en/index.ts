import type { Widen } from "../../translation";

import { app } from "./app";
import { common } from "./common";
import { bots } from "./bots";
import { botState } from "./bot-state";
import { chat } from "./chat";
import { auth } from "./auth";
import { invitations } from "./invitations";
import { errors } from "./errors";
import { connections } from "./connections";
import { apps } from "./apps";
import { passwords } from "./passwords";
import { roster } from "./roster";
import { shell } from "./shell";
import { menuEditor } from "./menu-editor";
import { sections } from "./sections";
import { knowledge } from "./knowledge";
import { memory } from "./memory";
import { abilities } from "./abilities";
import { botPage } from "./bot-page";
import { botSettings } from "./bot-settings";
import { botEditor } from "./bot-editor";
import { plan } from "./plan";
import { models } from "./models";
import { settings } from "./settings";
import { accounts } from "./accounts";
import { localModels } from "./local-models";
import { routines } from "./routines";
import { steps } from "./steps";
import { asks } from "./asks";
import { onboarding } from "./onboarding";
import { messaging } from "./messaging";
import { computer } from "./computer";
import { palette } from "./palette";
import { voice } from "./voice";
import { work } from "./work";
import { call } from "./call";
import { desktop } from "./desktop";
import { notifications } from "./notifications";
import { groups } from "./groups";
import { security } from "./security";
import { desktopSignIn } from "./desktop-sign-in";
import { company } from "./company";
import { board } from "./board";
import { files } from "./files";
import { topics } from "./topics";
import { trash } from "./trash";
import { transfer } from "./transfer";
import { people } from "./people";
import { installer } from "./installer";
import { actions } from "./actions";
import { activity } from "./activity";
import { following } from "./following";
import { colleagues } from "./colleagues";
import { readiness } from "./readiness";
import { views } from "./views";
import { data } from "./data";
import { bringOver } from "./bring-over";
import { lessons } from "./lessons";
import { mail } from "./mail";
import { meetings } from "./meetings";
import { rules } from "./rules";
import { readyJobs } from "./ready-jobs";
import { phone } from "./phone";
import { phonePermissions } from "./phone-permissions";

/** English catalog, one file per group. Turkish has exactly these keys, a translated language no others. */
export const en = {
  app,
  common,
  bots,
  botState,
  chat,
  auth,
  invitations,
  people,
  errors,
  connections,
  apps,
  passwords,
  roster,
  shell,
  menuEditor,
  sections,
  knowledge,
  memory,
  abilities,
  botPage,
  botSettings,
  botEditor,
  plan,
  models,
  settings,
  accounts,
  localModels,
  routines,
  steps,
  asks,
  onboarding,
  messaging,
  computer,
  palette,
  voice,
  call,
  desktop,
  notifications,
  groups,
  security,
  desktopSignIn,
  company,
  board,
  files,
  topics,
  trash,
  transfer,
  installer,
  actions,
  activity,
  following,
  colleagues,
  readiness,
  views,
  bringOver,
  lessons,
  mail,
  meetings,
  rules,
  data,
  phone,
  phonePermissions,
  readyJobs,
  work,
} as const;

/** The shape of a catalog that has every key. */
export type Catalog = Widen<typeof en>;
