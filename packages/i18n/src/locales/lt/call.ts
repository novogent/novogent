import type { Translated } from "../../translation";

export const call: Translated = {
  start: "Skambinti",
  startLabel: "Skambinti Botui {{name}}",
  heading: "Skambutis su Botu {{name}}",
  back: "Grįžti į skambutį",
  onCall: "Vyksta skambutis",
  status: {
    connecting: "Jungiamasi…",
    listening: "Klausosi",
    transcribing: "Mąsto",
    thinking: "Mąsto",
    speaking: "Kalba",
    waiting: "{{name}} laukia jūsų, pažvelkite į ekraną",
    ended: "Skambutis baigtas",
    muted: "Mikrofonas išjungtas",
  },
  you: "Jūs",
  spokenMark: "Pasakyta per skambutį",
  doneTalking: "Baigiau kalbėti",
  mute: "Išjungti mikrofoną",
  typeInstead: "Verčiau rašyti",
  end: "Baigti skambutį",
  openChat: "Atidaryti pokalbį",
  tryAgain: "Bandyti dar kartą",
  chooseVoice: "Pasirinkti balsą",
  turnByTurn: "Kalbėtis paeiliui",
  problems: {
    notSetUp:
      "{{name}} dar negali nei girdėti, nei kalbėti. Pasirinkite balsą ir galėsite kalbėtis.",
    notHeard: "Nepavyko suprasti. Pakartokite.",
    notSent: "Boto {{name}} tai nepasiekė. Pakartokite.",
    notSpoken: "Nepavyko to pasakyti balsu. Tekstas yra pokalbyje.",
    replyFailed: "{{name}} negalėjo atsakyti. Pakartokite arba baikite skambutį.",
    liveFailed:
      "Tiesioginis Boto {{name}} balsas nutrūko. Bandykite dar kartą arba kalbėkitės paeiliui.",
  },
};
