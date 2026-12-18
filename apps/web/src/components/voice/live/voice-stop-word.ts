// Third-party code under the MIT license, changed for Novogent: see THIRD_PARTY_NOTICES.md, "Live voice engines".
// Whether words a person said on a live call can be a request of their own, or are a reaction, a
// bare stop phrase or a question about how the work is going. Whole utterances only, so "stop the
// container" is a request and "stop" is not. The phrase lists are English, as Hermes's are.

const STOP_PHRASES: readonly string[] = [
  "stop",
  "stop listening",
  "stop it",
  "stop please",
  "please stop",
  "stop stop",
  "that is all",
  "that's all",
  "never mind",
  "nevermind",
  "end conversation",
  "end the conversation",
  "goodbye",
  "good bye",
  "bye",
  "cancel",
];

// Address prefixes so "ok stop" still counts, stripped before matching the phrase.
const ADDRESS_PREFIXES: readonly string[] = ["ok", "okay", "hey"];

// Normalise: Unicode-compose (so an NFD "отбой" from STT equals the NFC phrase
// in config.yaml), lowercase, turn punctuation from ANY script into spaces
// ("стоп!", "«отбой»", "停止。"), collapse whitespace. Transcripts and
// configured phrases go through the same function, so the match stays exact —
// like the backend's `is_voice_stop_phrase` — just punctuation-insensitive.
function normalize(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\p{P}+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripAddress(text: string): string {
  for (const prefix of ADDRESS_PREFIXES) {
    if (text === prefix) {
      // Bare address ("hermes") is not a stop command on its own.
      continue;
    }

    if (text.startsWith(`${prefix} `)) {
      return text.slice(prefix.length + 1).trim();
    }
  }

  return text;
}

const DEFAULT_PHRASES = STOP_PHRASES.map(normalize);

/** True when the entire utterance is a stop command, not one that merely contains "stop". */
function isVoiceStopCommand(transcript: string): boolean {
  if (!transcript) {
    return false;
  }

  const phrases = DEFAULT_PHRASES;
  const normalized = normalize(transcript);

  if (!normalized) {
    return false;
  }

  // Match with the address prefix stripped, and also as-is (so a bare "stop"
  // with no prefix still matches, and "please stop" — where "please" isn't a
  // prefix — matches directly).
  const candidates = new Set([normalized, stripAddress(normalized)]);

  for (const candidate of candidates) {
    if (phrases.includes(candidate)) {
      return true;
    }
  }

  return false;
}

// Said while a task runs, these ask how it is going: the voice answers them from the task's state,
// they never become work. Whole utterance only (after normalize: "how's" is "how s"), English only,
// like the cancel phrases.
const STATUS_QUESTIONS: readonly string[] = [
  "how far(?: along| on| in)? (?:are you|are we|is it|have you got)(?: with (?:it|that|this))?",
  "how (?:s|is) (?:it|that|this) (?:going|coming|coming along)",
  "(?:are you|is it) (?:done|finished|ready)",
  "(?:any|got any) (?:update|updates|news|progress)",
  "what (?:s|is) the (?:status|update|progress)",
  "status(?: update| check)?",
  "(?:are you )?still (?:working|on it|working on it)",
  "how much longer",
  "what s taking so long",
  "where are you (?:at|with (?:it|that))",
];

const STATUS_QUESTION = new RegExp(
  // A leading reaction ("Okay.", "Thanks.") does not make a status question a request.
  `^(?:(?:so|and|um|uh|okay|ok|hey|thanks|thank you|great|cool|nice|alright|all right|got it|perfect) )*(?:${STATUS_QUESTIONS.join("|")})(?: (?:yet|now|so far|there))?$`,
);

/** True when the whole utterance asks how the running task is going ("how far along are you?"). */
function isVoiceStatusQuestion(transcript: string): boolean {
  return STATUS_QUESTION.test(normalize(transcript));
}

/** "Okay." / "Thanks!" is a reaction: fewer words than this never make a request. */
const REQUEST_MIN_WORDS = 3;

/** The user said something that can be a request of its own: not a reaction, a stop phrase or a
 *  status question. */
export function isVoiceRequestWords(transcript: string): boolean {
  const words = transcript.split(/\s+/).filter(Boolean).length;

  return (
    words >= REQUEST_MIN_WORDS &&
    !isVoiceStopCommand(transcript) &&
    !isVoiceStatusQuestion(transcript)
  );
}
