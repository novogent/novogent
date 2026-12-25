import type { Asker } from "../access/authority";
import type { CallerActor } from "../index";
import type { CardHandling, CardView } from "../schemas/board";
import { CardRefused } from "./board";
import { keepChange } from "./card-runs";
import { setCheck } from "./checks";
import {
  changeChecker,
  companyCard,
  handTo,
  onBoard,
  refreshed,
  update,
  withCompanyCard,
  wordsOf,
} from "./company-board";
import { joinBody } from "./done-when";
import type { CompanySource } from "./installations";

/** The new words are kept, but the run on the old ones could not be ended. */
export class RunNotStopped extends Error {
  override name = "RunNotStopped";
}

/** What the run that could not be ended reads, since a comment reaches it while it works. */
const STILL_RUNNING =
  "The task on this card was changed. Read the card again now and follow what it says. What only the earlier version asked for no longer counts.";

/**
 * Changes what a card asks for, also while a Bot is on it: its run ends, both versions are kept and
 * the card goes back up next. The card is parked in between, where no Bot takes it, so that none
 * starts on the old words. When the run cannot be ended the new words are kept all the same, no
 * second run starts beside it, and it throws {@link RunNotStopped}.
 */
export function changeTask(
  source: CompanySource,
  input: {
    id: string;
    title?: string;
    body?: string;
    handling?: CardHandling;
    doneWhen?: readonly string[];
    checkedBy?: string | null;
  },
  { actor, name, asker }: { actor: CallerActor; name: string; asker: Asker },
): Promise<CardView> {
  const { id, checkedBy } = input;
  return withCompanyCard(source, id, async (home, native) => {
    const card = await companyCard(source, id);
    if (card.status === "done" || card.status === "archived") throw new CardRefused(id);
    const { body, lines, manner, checker } = await wordsOf(source, home, card, input);
    const { title, doneWhen, handling } = card;
    const before = { title, body: card.body, doneWhen, handling };
    const after = { title: input.title ?? title, body, doneWhen: [...lines], handling: manner };
    const reworded = JSON.stringify(before) !== JSON.stringify(after);
    if (!reworded && checker === (card.check?.botId ?? null)) return card;
    const words = { title: after.title, body: joinBody(body, lines, manner) };
    // Before the change: a worker that starts meanwhile must not carry new words with old rights.
    await handTo(source, home, { id, cardId: native }, asker);
    const running = card.status === "running";
    const ended =
      !running ||
      (await update(source, home, native, { status: "triage", ...words }).then(
        () => true,
        async () => {
          await update(source, home, native, words);
          return (await companyCard(source, id)).status !== "running";
        },
      ));
    if (reworded)
      await keepChange(source.db, {
        cardId: id,
        byKind: actor.kind,
        byId: actor.id,
        byName: name,
        before,
        after,
      });
    if (!running) {
      if (checkedBy !== undefined) await changeChecker(source, home, native, card, checker);
      await update(source, home, native, words);
      return companyCard(source, id);
    }
    if (checkedBy !== undefined) await setCheck(source.db, id, checker);
    if (!ended) {
      await onBoard(source, home, {
        op: "comment",
        id: native,
        body: STILL_RUNNING,
        author: name,
      }).catch(() => undefined);
      throw new RunNotStopped(id);
    }
    // The check read the old version, so the Bot that did the work goes on with the new one.
    if (card.maker) await update(source, home, native, { assign: true }, card.maker);
    await update(source, home, native, { status: "ready" }).catch((error: unknown) => {
      // A task it waits for was opened again meanwhile; Hermes moves it on once that one is done.
      if (!(error instanceof CardRefused)) throw error;
      return update(source, home, native, { status: "todo" });
    });
    return refreshed(source, id, home, true);
  });
}
