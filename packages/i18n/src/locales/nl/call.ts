import type { Translated } from "../../translation";

export const call: Translated = {
  start: "Bellen",
  startLabel: "{{name}} bellen",
  heading: "Oproep met {{name}}",
  back: "Terug naar de oproep",
  onCall: "In gesprek",
  status: {
    connecting: "Verbinding maken…",
    listening: "Luistert",
    transcribing: "Denkt na",
    thinking: "Denkt na",
    speaking: "Praat",
    waiting: "{{name}} heeft je nodig op het scherm",
    ended: "Oproep beëindigd",
    muted: "Gedempt",
  },
  you: "Jij",
  spokenMark: "Gezegd tijdens een oproep",
  doneTalking: "Klaar met praten",
  mute: "Dempen",
  typeInstead: "Liever typen",
  end: "Ophangen",
  openChat: "Chat openen",
  tryAgain: "Opnieuw proberen",
  chooseVoice: "Stem kiezen",
  turnByTurn: "Om de beurt praten",
  problems: {
    notSetUp: "{{name}} kan nog niet luisteren of praten. Kies een stem om te bellen.",
    notHeard: "Dat was niet te verstaan. Zeg het nog eens.",
    notSent: "Dat is niet aangekomen bij {{name}}. Zeg het nog eens.",
    notSpoken: "Voorlezen is niet gelukt. De tekst staat in de chat.",
    replyFailed: "{{name}} kon niet antwoorden. Zeg het nog eens of hang op.",
    liveFailed:
      "De live stem van {{name}} is weggevallen. Probeer het opnieuw of praat om de beurt.",
  },
};
