import type { Translated } from "../../translation";

export const call: Translated = {
  start: "Appeler",
  startLabel: "Appeler {{name}}",
  heading: "Appel avec {{name}}",
  back: "Revenir à l’appel",
  onCall: "En appel",
  status: {
    connecting: "Connexion…",
    listening: "Écoute",
    transcribing: "Réfléchit",
    thinking: "Réfléchit",
    speaking: "Parle",
    waiting: "{{name}} vous attend à l’écran",
    ended: "Appel terminé",
    muted: "Micro coupé",
  },
  you: "Vous",
  spokenMark: "Dit pendant un appel",
  doneTalking: "J’ai fini de parler",
  mute: "Couper le micro",
  typeInstead: "Passer à l’écrit",
  end: "Raccrocher",
  openChat: "Ouvrir la discussion",
  tryAgain: "Réessayer",
  chooseVoice: "Choisir une voix",
  turnByTurn: "Parler chacun son tour",
  problems: {
    notSetUp:
      "{{name}} ne peut pas encore vous entendre ni parler. Choisissez une voix pour discuter.",
    notHeard: "Votre message était inaudible. Répétez-le.",
    notSent: "Votre message n’est pas parvenu à {{name}}. Répétez-le.",
    notSpoken: "Impossible de le dire à voix haute. Le texte est dans la discussion.",
    replyFailed: "{{name}} n’a pas pu répondre. Répétez ou raccrochez.",
    liveFailed:
      "La voix en direct du Bot {{name}} s’est coupée. Réessayez ou parlez chacun votre tour.",
  },
};
