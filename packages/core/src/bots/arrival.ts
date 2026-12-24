/** What a Bot from elsewhere brings, as the server read it; `digest` names exactly these files. */
export interface Arrival {
  digest: string;
  instructions: { file: string; text: string }[];
  skills: { name: string; description: string }[];
  files: string[];
}

/** Texts that open from the list of files; every other one a Bot follows shows at once. */
const IN_THE_LIST = /^(?:skills|knowledge|preferences|scripts)\/|\.yaml$/;
/** The Bot's picture, the one file it neither reads nor runs. */
const PICTURE = /^assets\/avatar\.\w+$/;

/**
 * An arriving Bot as its reader meets it: the texts it follows, every file with its text or null,
 * and how many files nobody could read, which the owner accepts without having read them.
 */
export function arrivalParts(arrival: Arrival) {
  const texts = new Map(arrival.instructions.map(({ file, text }) => [file, text]));
  return {
    followed: arrival.instructions.filter(({ file }) => !IN_THE_LIST.test(file)),
    files: arrival.files.map((path) => ({ path, content: texts.get(path) ?? null })),
    unread: arrival.files.filter((file) => !texts.has(file) && !PICTURE.test(file)).length,
  };
}
