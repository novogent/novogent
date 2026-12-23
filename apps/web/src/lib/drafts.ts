import { draftStore } from "@novogent/core";

import { deviceStorage } from "./device-storage";

/** The unsent messages this device keeps, for every chat, topic and group. */
export const drafts = draftStore(typeof window === "undefined" ? null : deviceStorage());
