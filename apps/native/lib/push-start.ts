import { Platform } from "react-native";

import { Push } from "@/modules/push";

import { answerNote } from "./push-answer";
import { openNote } from "./push-opening";

// What runs before any screen: the press that started the app, and a button pressed while it is
// closed. `index.ts` loads it.

/** Runs a button of an Android note; AnswerService in `modules/push` starts it by its name. */
export async function answerPress(press: { tag?: unknown }): Promise<void> {
  const sent = await answerNote(press);
  if (typeof press.tag === "string") Push?.settle(press.tag, sent);
}

if (Push) {
  const take = () => {
    const note = Push?.takeOpening();
    if (note) openNote(note);
  };
  Push.addListener("onOpening", take);
  take();
}
if (Platform.OS === "ios") void import("./push-notes").then((notes) => notes.hearNotes());
