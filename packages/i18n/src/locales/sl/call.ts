import type { Translated } from "../../translation";

export const call: Translated = {
  start: "Pokliči",
  startLabel: "Pokliči Bota {{name}}",
  heading: "Klic z Botom {{name}}",
  back: "Nazaj na klic",
  onCall: "Med klicem",
  status: {
    connecting: "Povezovanje…",
    listening: "Posluša",
    transcribing: "Razmišlja",
    thinking: "Razmišlja",
    speaking: "Govori",
    waiting: "{{name}} vas čaka na zaslonu",
    ended: "Klic je končan",
    muted: "Mikrofon je izklopljen",
  },
  you: "Vi",
  spokenMark: "Izrečeno med klicem",
  doneTalking: "To je vse",
  mute: "Izklopi mikrofon",
  typeInstead: "Raje piši",
  end: "Končaj klic",
  openChat: "Odpri klepet",
  tryAgain: "Poskusi znova",
  chooseVoice: "Izberi glas",
  turnByTurn: "Govori izmenično",
  problems: {
    notSetUp: "{{name}} še ne sliši in ne govori. Za pogovor izberite glas.",
    notHeard: "Tega ni bilo mogoče razumeti. Povejte še enkrat.",
    notSent: "To ni prišlo do Bota {{name}}. Povejte še enkrat.",
    notSpoken: "Odgovora ni bilo mogoče izgovoriti. Besedilo je v klepetu.",
    replyFailed: "Bot {{name}} ni mogel odgovoriti. Povejte še enkrat ali končajte klic.",
    liveFailed:
      "Pogovor v živo z Botom {{name}} se je prekinil. Poskusite znova ali govorite izmenično.",
  },
};
