import type { Translated } from "../../translation";

export const call: Translated = {
  start: "Anrufen",
  startLabel: "{{name}} anrufen",
  heading: "Anruf mit {{name}}",
  back: "Zurück zum Anruf",
  onCall: "Im Gespräch",
  status: {
    connecting: "Wird verbunden…",
    listening: "Hört zu",
    transcribing: "Denkt nach",
    thinking: "Denkt nach",
    speaking: "Spricht",
    waiting: "{{name}} braucht dich am Bildschirm",
    ended: "Anruf beendet",
    muted: "Stumm",
  },
  you: "Du",
  spokenMark: "Im Anruf gesagt",
  doneTalking: "Fertig gesprochen",
  mute: "Stummschalten",
  typeInstead: "Lieber tippen",
  end: "Auflegen",
  openChat: "Chat öffnen",
  tryAgain: "Erneut versuchen",
  chooseVoice: "Stimme auswählen",
  turnByTurn: "Abwechselnd sprechen",
  problems: {
    notSetUp: "{{name}} kann noch nicht hören oder sprechen. Wähle eine Stimme, um loszureden.",
    notHeard: "Das war nicht zu verstehen. Sag es noch einmal.",
    notSent: "Das ist nicht bei {{name}} angekommen. Sag es noch einmal.",
    notSpoken: "Das konnte nicht vorgelesen werden. Der Text steht im Chat.",
    replyFailed: "{{name}} konnte nicht antworten. Sag es noch einmal oder leg auf.",
    liveFailed:
      "Die Live-Stimme von {{name}} ist ausgefallen. Versuch es noch einmal oder sprecht abwechselnd.",
  },
};
