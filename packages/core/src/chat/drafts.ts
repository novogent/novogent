import { keptDraftSchema, type DraftQuote } from "@novogent/api/schemas/drafts";

/** What stands unsent in a message box: the words, and the passages quoted above them. */
export interface DraftContent {
  text: string;
  quotes: DraftQuote[];
}

export const NO_DRAFT: DraftContent = { text: "", quotes: [] };

const same = (one: DraftContent, other: DraftContent): boolean =>
  one.text === other.text && JSON.stringify(one.quotes) === JSON.stringify(other.quotes);

/** The part of a key-value store drafts need: the web's localStorage fits it. */
export interface DraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const key = (chat: string) => `novogent:draft:${chat}`;

/** What a device knows of a draft in the account: the version it last had, and whether its text is newer. */
const syncKey = (chat: string) => `novogent:draft:~${chat}`;

/** Where a group's unsent message is kept, apart from every Bot's and topic's. */
export const groupDraftKey = (groupId: string) => `group/${groupId}`;

/**
 * The unsent message of a chat, topic or group on this device. Storage that refuses (private mode,
 * quota) reads as no draft and drops the write; a draft is a convenience, never the only copy of a
 * sent message.
 */
export function draftStore(storage: DraftStorage | null) {
  return {
    read(botId: string): DraftContent {
      try {
        const kept: unknown = JSON.parse(storage?.getItem(key(botId)) ?? "null");
        const read = keptDraftSchema.safeParse(kept);
        return read.success ? read.data : NO_DRAFT;
      } catch {
        return NO_DRAFT;
      }
    },
    write(botId: string, draft: DraftContent): void {
      try {
        if (draft.text.trim() || draft.quotes.length)
          storage?.setItem(key(botId), JSON.stringify(draft));
        else storage?.removeItem(key(botId));
      } catch {
        // Unwritable storage keeps the draft in memory only.
      }
    },
  };
}

/** The account's copy of the drafts, as the `drafts` procedures serve it. */
export interface DraftAccount {
  get(chat: string): Promise<(DraftContent & { version: number }) | null>;
  save(chat: string, draft: DraftContent): Promise<{ version: number | null }>;
}

/** A pause this long in the typing saves the draft to the account. */
const SAVE_AFTER_MS = 800;

/**
 * Drafts kept on the device at once and in the person's account after a pause, so a message begun
 * on one device goes on at the next. Text here that the account does not have yet wins over the
 * account's; otherwise a newer version there, or its absence once the message was sent, wins.
 */
export function syncedDrafts(
  storage: DraftStorage | null,
  account: DraftAccount,
  maxChars: number,
) {
  const local = draftStore(storage);
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const saving = new Set<string>();
  /** Counts the writes of a chat, so an answer that comes after more typing is known as old. */
  const writes = new Map<string, number>();
  /** Counts the questions to the account about a chat: only the last one's answer is taken. */
  const pulls = new Map<string, number>();
  const memory = new Map<string, { version: number | null; unsaved: boolean }>();

  const known = (chat: string) => {
    const held = memory.get(chat);
    if (held) return held;
    try {
      const [version, unsaved] = (storage?.getItem(syncKey(chat)) ?? "").split(" ");
      return { version: version ? Number(version) : null, unsaved: unsaved === "unsaved" };
    } catch {
      return { version: null, unsaved: false };
    }
  };
  const know = (chat: string, state: { version: number | null; unsaved: boolean }) => {
    memory.set(chat, state);
    try {
      if (state.version === null && !state.unsaved) storage?.removeItem(syncKey(chat));
      else
        storage?.setItem(syncKey(chat), `${state.version ?? ""} ${state.unsaved ? "unsaved" : ""}`);
    } catch {
      // The memory above holds it for this visit.
    }
  };

  const save = async (chat: string, through: DraftAccount): Promise<void> => {
    clearTimeout(timers.get(chat));
    timers.delete(chat);
    if (saving.has(chat)) return;
    const draft = local.read(chat);
    // Neither copy may stand in for the other here, so the longer text waits on this device.
    if (draft.text.length > maxChars) return;
    const at = writes.get(chat) ?? 0;
    saving.add(chat);
    try {
      const { version } = await through.save(chat, draft);
      know(chat, { version, unsaved: (writes.get(chat) ?? 0) !== at });
    } catch {
      // Still marked unsaved: the next pause, or the next opening of the chat, saves it.
      return;
    } finally {
      saving.delete(chat);
    }
    if (known(chat).unsaved && !timers.has(chat)) later(chat);
  };
  const later = (chat: string) => {
    clearTimeout(timers.get(chat));
    timers.set(
      chat,
      setTimeout(() => void save(chat, account), SAVE_AFTER_MS),
    );
  };

  return {
    read: local.read,
    write(chat: string, draft: DraftContent): void {
      if (same(draft, local.read(chat))) return;
      local.write(chat, draft);
      writes.set(chat, (writes.get(chat) ?? 0) + 1);
      know(chat, { ...known(chat), unsaved: true });
      // A message that was sent leaves the account at once: an app that closes within the pause
      // would find it unsent again.
      if (same(draft, NO_DRAFT)) void save(chat, account);
      else later(chat);
    },
    /** What another device left in `chat`, or null while what stands here holds. */
    async pull(chat: string): Promise<DraftContent | null> {
      if (known(chat).unsaved) {
        await save(chat, account);
        return null;
      }
      const at = writes.get(chat) ?? 0;
      const asked = (pulls.get(chat) ?? 0) + 1;
      pulls.set(chat, asked);
      const found = await account.get(chat).catch(() => undefined);
      if (found === undefined || (writes.get(chat) ?? 0) !== at || pulls.get(chat) !== asked)
        return null;
      const here = local.read(chat);
      const { version } = known(chat);
      if (found ? found.version === version : version === null) {
        // A draft from before the account kept any goes up as it is.
        if (!found && !same(here, NO_DRAFT)) {
          know(chat, { version: null, unsaved: true });
          later(chat);
        }
        return null;
      }
      const draft = found ? { text: found.text, quotes: found.quotes } : NO_DRAFT;
      local.write(chat, draft);
      know(chat, { version: found?.version ?? null, unsaved: false });
      return same(draft, here) ? null : draft;
    },
    /** Saves what still waits for its pause, through `parting` as the page goes away. */
    flush(parting: DraftAccount = account): void {
      for (const chat of timers.keys()) void save(chat, parting);
    },
  };
}

/**
 * Words quoted in a group without their mentions: an @name there asks a Bot, and quoting what was
 * said before asks nobody.
 */
export const withoutMentions = (text: string): string => text.replace(/(^|[\s(])@(?=\S)/g, "$1");
