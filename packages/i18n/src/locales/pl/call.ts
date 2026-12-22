import type { Translated } from "../../translation";

export const call: Translated = {
  start: "Zadzwoń",
  startLabel: "Zadzwoń do Bota {{name}}",
  heading: "Rozmowa głosowa z Botem {{name}}",
  back: "Wróć do rozmowy głosowej",
  onCall: "Trwa rozmowa",
  status: {
    connecting: "Łączenie…",
    listening: "Słucha",
    transcribing: "Myśli",
    thinking: "Myśli",
    speaking: "Mówi",
    waiting: "{{name}} czeka na ciebie na ekranie",
    ended: "Rozmowa zakończona",
    muted: "Mikrofon wyciszony",
  },
  you: "Ty",
  spokenMark: "Z rozmowy głosowej",
  doneTalking: "To wszystko",
  mute: "Wycisz",
  typeInstead: "Wolę pisać",
  end: "Zakończ rozmowę",
  openChat: "Otwórz czat",
  tryAgain: "Spróbuj ponownie",
  chooseVoice: "Wybierz głos",
  turnByTurn: "Mów na zmianę",
  problems: {
    notSetUp: "{{name}} jeszcze nie słyszy ani nie mówi. Wybierz głos, żeby porozmawiać.",
    notHeard: "Nie udało się tego zrozumieć. Powiedz to jeszcze raz.",
    notSent: "To nie dotarło do Bota {{name}}. Powiedz to jeszcze raz.",
    notSpoken: "Nie udało się powiedzieć tego na głos. Treść jest na czacie.",
    replyFailed:
      "Bot {{name}} nie zdołał odpowiedzieć. Powiedz to jeszcze raz albo zakończ rozmowę.",
    liveFailed: "Głos Bota {{name}} na żywo się urwał. Spróbuj ponownie albo mów na zmianę.",
  },
};
