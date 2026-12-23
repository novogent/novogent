import type { Translated } from "../../translation";

export const call: Translated = {
  start: "Nazovi",
  startLabel: "Nazovi Bota {{name}}",
  heading: "Poziv s Botom {{name}}",
  back: "Natrag na poziv",
  onCall: "U pozivu",
  status: {
    connecting: "Povezivanje…",
    listening: "Sluša",
    transcribing: "Razmišlja",
    thinking: "Razmišlja",
    speaking: "Govori",
    waiting: "{{name}} vas treba na zaslonu",
    ended: "Poziv je završen",
    muted: "Mikrofon je isključen",
  },
  you: "Vi",
  spokenMark: "Izgovoreno u pozivu",
  doneTalking: "To je sve",
  mute: "Isključi mikrofon",
  typeInstead: "Radije piši",
  end: "Završi poziv",
  openChat: "Otvori razgovor",
  tryAgain: "Pokušaj ponovno",
  chooseVoice: "Odaberi glas",
  turnByTurn: "Razgovaraj naizmjenično",
  problems: {
    notSetUp: "{{name}} još ne može čuti ni govoriti. Za razgovor odaberite glas.",
    notHeard: "To se nije razumjelo. Recite ponovno.",
    notSent: "To nije stiglo do Bota {{name}}. Recite ponovno.",
    notSpoken: "Odgovor se nije mogao izgovoriti. Tekst je u razgovoru.",
    replyFailed: "{{name}} ne može odgovoriti. Recite ponovno ili završite poziv.",
    liveFailed:
      "Glas uživo za Bota {{name}} je prekinut. Pokušajte ponovno ili razgovarajte naizmjenično.",
  },
};
