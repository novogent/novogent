import { type CallMode, type LiveEngine, type LiveStatus } from "@novogent/api/schemas/voice";
import type {
  SpeechWord,
  VoiceChoice,
  VoiceOption,
  VoiceStatus,
} from "@novogent/api/schemas/voice";
import { SPEECH_WORDS_MAX } from "@novogent/api/schemas/voice";
import { useTranslation } from "@novogent/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { clearLiveGrants } from "../voice/live/voice-live-grant.ts";
import type { VoicePlatform } from "../voice/platform.ts";
import { errorCode } from "../voice/problems.ts";
import { VoicePlayer } from "../voice/voice-player.ts";
import { VoiceWire } from "../voice/voice-wire.ts";
import { useApi } from "./api.ts";

const engineOf = (mode: CallMode): LiveEngine | null =>
  mode === "auto" || mode === "chained" ? null : mode;

/** The engine a call mode names when its keys cannot start it; the other modes always can. */
export function blockedEngine(status: LiveStatus, mode: CallMode): LiveEngine | null {
  const engine = engineOf(mode);
  return engine && !status.engines.find((row) => row.engine === engine)?.available ? engine : null;
}

/** Availability and the current mode always describe the named Bot, even when applying to all. */
export function useCallModes(botId: string) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.voice.live.status.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
  }).data;
}

/** Saves how calls run. The scope switch stays locked until this or a voice has finished saving. */
export function useCallModeChoice(name: string) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return useMutation(
    orpc.voice.live.choose.mutationOptions({
      onSuccess: ({ ok }, input) => {
        clearLiveGrants();
        void queryClient.invalidateQueries({
          queryKey: input.everyBot
            ? orpc.voice.live.status.key()
            : orpc.voice.live.status.key({ input: { botId: input.botId } }),
        });
        if (!ok) {
          tell({
            tone: "error",
            text: t(input.everyBot ? "voice.calls.partial" : "voice.calls.failed"),
          });
          return;
        }
        const mode = t(`voice.calls.modes.${input.mode}`);
        tell({
          text: t(input.everyBot ? "voice.calls.savedAll" : "voice.calls.saved", { mode, name }),
        });
      },
      onError: () => tell({ tone: "error", text: t("voice.calls.failed") }),
    }),
  );
}

/** The voice a Bot uses, in a word or two, for a row's detail. */
export function useVoiceName(status: VoiceStatus | undefined): string | undefined {
  const { t } = useTranslation();
  if (!status) return undefined;
  return status.inUse === "other"
    ? t("voice.sheet.other")
    : t(`voice.sheet.options.${status.inUse}`);
}

/** What one Bot hears and speaks with, for a settings row or a call. */
export function useVoiceStatus(botId: string, enabled = true) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.voice.status.queryOptions({ input: { botId } }),
    enabled,
    retry: false,
    meta: { ownErrorState: true },
  });
}

/**
 * Which voice the Bots hear and speak with. A press saves (there is no Done) and a voice that can
 * speak says hello, which is the test that it works. It reads and previews the named Bot, even when
 * saving for every Bot.
 */
export function useVoiceChoices({
  botId,
  name,
  platform,
}: {
  botId: string;
  name: string;
  platform: VoicePlatform;
}) {
  const { t } = useTranslation();
  const { orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const status = useQuery({
    ...orpc.voice.status.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
    refetchInterval: (query) => (query.state.data?.settingUp ? 5_000 : false),
  });
  const [keyFor, setKeyFor] = useState<VoiceChoice | null>(null);
  const [everyBot, setEveryBot] = useState(false);
  const owner = access.data?.superadmin === true;
  const callMode = useCallModeChoice(name);
  const failed = (text: string) => tell({ tone: "error", text });
  // Made inside the tap, so a phone lets the hello play once the voice is saved.
  const hello = useRef<{ player: VoicePlayer; done: () => void } | null>(null);
  const prepareHello = () => {
    hello.current?.done();
    const wire = new VoiceWire(botId, platform);
    const player = new VoicePlayer(wire, platform, { aloud: true });
    const done = () => {
      if (hello.current?.player === player) hello.current = null;
      player.close();
      wire.close();
    };
    player.onIdle = done;
    player.onProblem = done;
    hello.current = { player, done };
  };
  useEffect(() => () => hello.current?.done(), []);

  const refresh = (all: boolean) => {
    const target = all ? undefined : { input: { botId } };
    void queryClient.invalidateQueries({ queryKey: orpc.voice.status.key(target) });
    void queryClient.invalidateQueries({ queryKey: orpc.voice.live.status.key(target) });
  };
  const choose = useMutation(
    orpc.voice.choose.mutationOptions({
      gcTime: 0,
      onSuccess: ({ ok }, input) => {
        setKeyFor(null);
        if (input.key) clearLiveGrants();
        refresh(input.everyBot === true);
        if (!ok) {
          hello.current?.done();
          failed(
            !input.everyBot
              ? t("voice.sheet.failed")
              : input.key
                ? t("voice.sheet.partialKey")
                : t("voice.sheet.partial"),
          );
          return;
        }
        const voice = t(`voice.sheet.options.${input.choice}`);
        tell({
          text: t(input.everyBot ? "voice.sheet.savedAll" : "voice.sheet.saved", { name, voice }),
        });
        hello.current?.player.say(t("voice.sheet.hello", { name }));
      },
      onError: (error, input) => {
        hello.current?.done();
        const code = errorCode(error);
        if (code === "KEY_NEEDED" || code === "KEY_REJECTED") setKeyFor(input.choice);
        else failed(t("voice.sheet.failed"));
      },
    }),
  );
  const setUp = useMutation(
    orpc.voice.setUp.mutationOptions({
      onSuccess: () => refresh(false),
      onError: () => failed(t("voice.sheet.failed")),
    }),
  );
  const saving = choose.isPending || callMode.isPending || setUp.isPending;
  const code = errorCode(choose.error);

  return {
    status,
    /** Only the owner changes voices; `member` once it is known that this person is not. */
    owner,
    member: access.isSuccess && !owner,
    saving,
    callMode,
    everyBot,
    setEveryBot: (next: boolean) => {
      hello.current?.done();
      setKeyFor(null);
      choose.reset();
      setEveryBot(next);
    },
    /** The voice whose key is asked for now. */
    keyFor,
    keyProblem:
      code === "KEY_REJECTED"
        ? t("voice.sheet.keyRejected")
        : code === "KEY_NEEDED"
          ? t("voice.sheet.keyNeeded")
          : null,
    giveKey: (choice: VoiceChoice, key: string) => {
      prepareHello();
      choose.mutate({ botId, everyBot, choice, key });
    },
    busy: (option: VoiceOption) =>
      (choose.isPending && choose.variables?.choice === option.id) ||
      (option.needs === "setup" && status.data?.settingUp === true),
    pick: (option: VoiceOption) => {
      if (!owner || saving) return;
      if (option.needs === "key" || keyFor === option.id) {
        setKeyFor(keyFor === option.id ? null : option.id);
        choose.reset();
        return;
      }
      setKeyFor(null);
      if (option.needs === "setup") {
        if (!status.data?.settingUp) setUp.mutate({ botId });
        return;
      }
      prepareHello();
      choose.mutate({ botId, everyBot, choice: option.id });
    },
  };
}

/** The names and terms the person taught speech-to-text. */
export function useSpeechWords() {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const queryClient = useQueryClient();
  const words = useQuery({ ...orpc.voice.words.queryOptions(), meta: { ownErrorState: true } });
  const save = useMutation(
    orpc.voice.setWords.mutationOptions({
      onSuccess: (kept) => queryClient.setQueryData(orpc.voice.words.queryKey(), kept),
    }),
  );
  const count = words.data?.length;
  return {
    words: words.data,
    failed: words.isError && !words.data,
    save,
    detail:
      count === undefined
        ? undefined
        : count
          ? t("voice.words.count", { count })
          : t("voice.words.none"),
  };
}

interface WordDraft {
  key: number;
  word: string;
  heardAs: string;
}

/** The list of names and terms while it is edited; there is always a row to type into at first. */
export function useSpeechWordRows(words: SpeechWord[]) {
  const [rows, setRows] = useState<WordDraft[]>(() =>
    (words.length ? words : [{ word: "", heardAs: null }]).map((each, key) => ({
      key,
      word: each.word,
      heardAs: each.heardAs ?? "",
    })),
  );
  const [next, setNext] = useState(rows.length);
  const [added, setAdded] = useState<number | null>(null);
  return {
    rows,
    /** The row that was just added, which takes the cursor. */
    added,
    full: rows.length >= SPEECH_WORDS_MAX,
    change: (key: number, patch: Partial<Omit<WordDraft, "key">>) =>
      setRows((current) =>
        current.map((each) => (each.key === key ? { ...each, ...patch } : each)),
      ),
    add: () => {
      setRows((current) => [...current, { key: next, word: "", heardAs: "" }]);
      setAdded(next);
      setNext(next + 1);
    },
    remove: (key: number) => setRows((current) => current.filter((each) => each.key !== key)),
    /** The rows that hold a word, as they are saved. */
    kept: (): SpeechWord[] =>
      rows.flatMap(({ word, heardAs }) =>
        word.trim() ? [{ word: word.trim(), heardAs: heardAs.trim() || null }] : [],
      ),
  };
}
