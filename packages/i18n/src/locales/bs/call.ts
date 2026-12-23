import type { Translated } from "../../translation";

export const call: Translated = {
  start: "Pozovi",
  startLabel: "Pozovi Bota {{name}}",
  heading: "Poziv s Botom {{name}}",
  back: "Nazad na poziv",
  onCall: "Poziv u toku",
  status: {
    connecting: "Povezivanje…",
    listening: "Sluša",
    transcribing: "Razmišlja",
    thinking: "Razmišlja",
    speaking: "Govori",
    waiting: "{{name}} vas čeka na ekranu",
    ended: "Poziv je završen",
    muted: "Mikrofon isključen",
  },
  you: "Vi",
  spokenMark: "Rečeno u pozivu",
  doneTalking: "To je sve",
  mute: "Isključi mikrofon",
  typeInstead: "Radije piši",
  end: "Završi poziv",
  openChat: "Otvori razgovor",
  tryAgain: "Pokušaj ponovo",
  chooseVoice: "Odaberi glas",
  turnByTurn: "Razgovaraj naizmjenično",
  problems: {
    notSetUp: "{{name}} još ne može ni čuti ni govoriti. Odaberite glas za razgovor.",
    notHeard: "To se nije dobro čulo. Recite ponovo.",
    notSent: "To nije stiglo do Bota {{name}}. Recite ponovo.",
    notSpoken: "Odgovor se ne može izgovoriti. Tekst je u razgovoru.",
    replyFailed: "{{name}} ne može odgovoriti. Recite ponovo ili završite poziv.",
    liveFailed:
      "Glas uživo Bota {{name}} je prekinut. Pokušajte ponovo ili razgovarajte naizmjenično.",
  },
};
