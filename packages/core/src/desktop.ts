/**
 * The part of core the desktop app's main process runs to follow a company that has no page open:
 * the live feed, the roster's rows and what the tray and the notes say. Its own entry, so the main
 * process bundles no React.
 */
export * from "./live-feed.ts";
export { isRefused, watchSilence } from "./live.ts";
export * from "./notifications/calls.ts";
export * from "./notifications/desktop.ts";
export { botsPutOff, putOffsOf, type PutOffs } from "./company/put-off.ts";
export {
  rosterRows,
  welcomeBots,
  type RestedAt,
  type RosterRow,
  type SeenMarks,
} from "./roster.ts";
export { machineLabels, rosterWords, type RosterTranslate } from "./roster-words.ts";
