import type { Database } from "@novogent/db";
import { invitation } from "@novogent/db/schema/invitations";
import { and, eq } from "drizzle-orm";

import type { Person, ServerContext } from "../context";
import { shownName } from "./organization";

// The short start of a person who came with an invitation. They hold no setting of the installation,
// so a Bot shows them one useful result and keeps how they like to be answered, for them alone.

const openFor = (userId: string) =>
  and(eq(invitation.usedBy, userId), eq(invitation.introduction, "open"));

/** Ends it for this person; nothing changes for one who has none. */
export async function finishIntroduction(db: Database, userId: string): Promise<void> {
  await db.update(invitation).set({ introduction: "done" }).where(openFor(userId));
}

/**
 * What the Bot the invitation opens first is told about them, or any Bot they write to when it names
 * none; empty once the introduction is over.
 */
export async function introductionNote(
  { db }: Pick<ServerContext, "db">,
  botId: string,
  person: Person,
): Promise<string> {
  const [row] = await db
    .select({ primaryBot: invitation.primaryBot })
    .from(invitation)
    .where(openFor(person.id))
    .limit(1);
  if (!row || (row.primaryBot !== null && row.primaryBot !== botId)) return "";
  const name = shownName(person.name);
  return [
    `# ${name} is new here`,
    `An owner invited ${name} to this workspace, and you give them their start. The installation's settings are not theirs, so bring none of them up.`,
    [
      "- What they ask for comes first. When they only say hello, tell them in one sentence what you do for people here, offer two or three concrete things and do the one they pick.",
      "- After the first result, ask once how they like to be answered, such as short or detailed. Keep what they say with `rules.save` and scope `person`. It then holds for them with every Bot.",
      "- In the same message, say that they can bring over what another assistant knows about them [here](/bring-over).",
      "- In the same message, say that Settings, Notifications on their phone lets answers reach them there.",
      "- Then run `setup.finishIntroduction`, also when they want none of this. Never call it an introduction or a list of steps to them.",
    ].join("\n"),
  ].join("\n\n");
}
