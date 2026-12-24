import type { SoundContext, VoicePlatform } from "@novogent/core";
import { useMemo } from "react";
import { AudioContext } from "react-native-audio-api";

import { liveMicrophone, record, turnMicrophone } from "./audio-mic";
import { VoicePeer } from "./audio-peer";
import { CALL_MODE, holdSound, inCallMode, onRevive } from "./audio-session";
import { useSession } from "./session";
import { outgoingFile, removeTemporary } from "./temporary-files";
import { LocalFile } from "./upload";

/** A context that holds the phone's sound until it closes. */
export function openSound({
  rate,
  aloud = false,
}: { rate?: number; aloud?: boolean } = {}): AudioContext | null {
  const { release } = holdSound(aloud ? "aloud" : "tone");
  try {
    const context = new AudioContext({
      ...(rate ? { sampleRate: rate } : {}),
      ...(CALL_MODE && inCallMode() ? { androidOutputProfile: "voiceCommunication" as const } : {}),
    });
    const forget = onRevive(() => context.resume());
    const close = context.close.bind(context);
    context.close = async () => {
      forget();
      try {
        await close();
      } finally {
        release();
      }
    };
    return context;
  } catch {
    release();
    return null;
  }
}

/** What the phone gives the shared voice and calls; `socket` opens one as the signed-in person. */
const phoneVoice = (socket: VoicePlatform["socket"]): VoicePlatform => ({
  // The phone asks when the microphone is first needed; a refusal comes back as an error.
  micAvailable: () => true,
  soundContext: (options): SoundContext | null => openSound(options),
  turnMicrophone,
  liveMicrophone,
  livePeer: (events) => new VoicePeer(events),
  record,
  socket,
  async wavFile(wav) {
    const file = outgoingFile("turn.wav");
    await file.write(wav);
    return new LocalFile(file.uri, "turn.wav", "audio/wav", 0, wav.byteLength);
  },
  forget(file) {
    if (file instanceof LocalFile) removeTemporary(file.uri);
  },
});

/** The open workspace's voice on this phone. */
export function useVoicePlatform(): VoicePlatform {
  const { socket } = useSession();
  return useMemo(() => phoneVoice(socket), [socket]);
}
