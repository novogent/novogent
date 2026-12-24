import {
  conversationOnScreen,
  type DesktopNote,
  desktopNotePath,
} from "@novogent/core/notifications";
import * as Notifications from "expo-notifications";
import { z } from "zod";

import { words } from "@/lib/words";

import { answerNote } from "./push-answer";
import { openNote } from "./push-opening";

// The notes an iPhone or iPad writes itself while the app is open (ADR-018). A push the simulator
// delivers carries the server's fields under `body` and takes the same way.

const dataSchema = z.object({
  href: z.string(),
  id: z.string().optional(),
  workspace: z.string().optional(),
  device: z.string().optional(),
  decision: z.string().optional(),
  call: z.string().optional(),
});
type NoteData = z.infer<typeof dataSchema>;

let onScreen: string | null = null;
/** The conversation in front of the person, whose news they see arrive. */
export const setOnScreen = (conversation: string | null) => {
  onScreen = conversation;
};

function shows({ request }: Notifications.Notification): boolean {
  const data = dataSchema.safeParse(request.content.data);
  if (!data.success || onScreen === null) return true;
  const [path = "", search = ""] = data.data.href.split("?");
  return conversationOnScreen(path, search) !== onScreen;
}

/** The conversation an Android note is about, from the tag the server gave it (`tagOf` there). */
function conversationOfTag(tag: string): string | null {
  const [, kind, about = ""] = /^novogent-(bot|topic|group)-(.+)$/.exec(tag) ?? [];
  if (kind === "bot") return conversationOnScreen(`/bots/${about}`, "");
  if (kind === "group") return conversationOnScreen(`/groups/${about}`, "");
  // A Bot's id has no dash.
  const cut = about.indexOf("-");
  if (kind !== "topic" || cut < 1) return null;
  const topic = new URLSearchParams({ topic: about.slice(cut + 1) }).toString();
  return conversationOnScreen(`/bots/${about.slice(0, cut)}`, topic);
}

/** Takes away the notes of the conversation the person has just opened. */
export async function takeReadNotes(workspace: string, conversation: string): Promise<void> {
  const about = ({ request: { identifier, content } }: Notifications.Notification) => {
    const data = dataSchema.safeParse(content.data);
    if (data.success) {
      const [path = "", search = ""] = data.data.href.split("?");
      return data.data.workspace === workspace ? conversationOnScreen(path, search) : null;
    }
    // The library names a note it did not write itself by its system tag.
    const tag = decodeURIComponent(/[?&]tag=([^&]*)/.exec(identifier)?.[1] ?? "");
    return tag.startsWith(`${workspace}|`)
      ? conversationOfTag(tag.slice(workspace.length + 1))
      : null;
  };
  const shown = await Notifications.getPresentedNotificationsAsync();
  await Promise.all(
    shown
      .filter((note) => about(note) === conversation)
      .map(({ request }) => Notifications.dismissNotificationAsync(request.identifier)),
  );
}

/** Shows a note under the name `identifier`, in the place of an older one of the same name. */
async function show(
  identifier: string,
  content: Notifications.NotificationContentInput & { data: NoteData },
): Promise<void> {
  await Notifications.scheduleNotificationAsync({ identifier, content, trigger: null });
}

/** One conversation keeps one note, and the notes of one Bot stand together. */
export async function showNote(workspace: string, note: DesktopNote): Promise<void> {
  const href = desktopNotePath(note);
  const botId = "botId" in note ? note.botId : null;
  const decision = "decision" in note ? note.decision : undefined;
  const denial = "notAsked" in note ? note.notAsked : undefined;
  const buttons = decision?.actions ?? (denial ? [{ id: "notAsked", label: denial }] : []);
  const identifier = `${workspace}|${href}${denial ? "|call" : ""}`;
  // The system takes buttons only as a category, so each note with buttons has one of its own.
  const category = identifier.replace(/\W/g, "_");
  if (buttons.length > 0)
    await Notifications.setNotificationCategoryAsync(
      category,
      buttons.map(({ id, label }) => ({
        identifier: id,
        buttonTitle: label,
        options: { opensAppToForeground: false, isAuthenticationRequired: true },
      })),
    );
  await show(identifier, {
    title: note.title,
    body: note.body,
    sound: note.silent ? false : "default",
    threadIdentifier: `${workspace}/${botId ?? "company"}`,
    ...(buttons.length > 0 ? { categoryIdentifier: category } : {}),
    data: {
      href,
      workspace,
      id: note.eventId ?? identifier,
      ...(decision ? { decision: decision.id } : {}),
      ...(denial && botId ? { call: botId } : {}),
    },
  });
}

async function respond({
  actionIdentifier: action,
  notification: { request },
}: Notifications.NotificationResponse): Promise<void> {
  Notifications.clearLastNotificationResponse();
  const { title, data } = request.content;
  const read = dataSchema.safeParse(data);
  if (!read.success) return;
  const note = { ...read.data, id: read.data.id ?? request.identifier };
  if (action === Notifications.DEFAULT_ACTION_IDENTIFIER)
    return openNote({ ...note, at: Date.now() });
  if (await answerNote({ ...note, action })) return;
  // The answer was not taken: the note comes back without buttons and opens the page that takes it.
  const { href, workspace, device } = note;
  await show(request.identifier, {
    title,
    body: words().t("phone.push.failed"),
    data: { href, ...(workspace ? { workspace } : {}), ...(device ? { device } : {}) },
  });
}

/** Shows what arrives while the app is open, and hears each press, the one that started the app too. */
export function hearNotes(): void {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const shown = shows(notification);
      return {
        shouldShowBanner: shown,
        shouldShowList: shown,
        shouldPlaySound: shown && notification.request.content.sound !== null,
        shouldSetBadge: false,
      };
    },
  });
  Notifications.addNotificationResponseReceivedListener((response) => void respond(response));
  const first = Notifications.getLastNotificationResponse();
  if (first) void respond(first);
}
