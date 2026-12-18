// A voice note travels the way Hermes writes one a person sent it on a messaging platform
// (`transcript_note` in gateway/run_inbound_transcription.py at 0.23.4): the words in quotes, then
// `[User sent audio: <path>]` on its own line. The Bot reads it as Hermes's own Bots do, and the
// chat shows the recording again from the stored message.

/** Recording types Hermes's transcription takes (it names the temporary file by them). */
export const RECORDING_TYPE = /^(audio\/[\w.+-]+|video\/webm)(;.*)?$/i;

const NOTE = /^"([\s\S]*)"\n\[User sent audio: ([^\]\n]+)\]$/;

const EXTENSIONS: Record<string, string> = {
  "audio/webm": "webm",
  "video/webm": "webm",
  "audio/ogg": "ogg",
  "audio/opus": "opus",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/flac": "flac",
};

/** The message text of a voice note: its words and where its recording is staged. */
export function voiceNoteText(words: string, path: string): string {
  return `"${words}"\n[User sent audio: ${path}]`;
}

/** A stored message that is a voice note, as its words and its recording; null for any other. */
export function readVoiceNote(stored: string): { words: string; path: string } | null {
  const found = NOTE.exec(stored.trim());
  const path = found?.[2]?.trim();
  return found && path ? { words: found[1] ?? "", path } : null;
}

/** The name a recording of `type` is staged under; its extension is one a chat can play back. */
export function voiceNoteName(type: string, at: number = Date.now()): string {
  const bare = type.split(";")[0]?.trim().toLowerCase() ?? "";
  return `voice-note-${at}.${EXTENSIONS[bare] ?? "ogg"}`;
}
