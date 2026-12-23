import type { Translated } from "../../translation";

export const call: Translated = {
  start: "Повикај",
  startLabel: "Гласовен повик со {{name}}",
  heading: "Повик со {{name}}",
  back: "Назад кон повикот",
  onCall: "Во повик",
  status: {
    connecting: "Се поврзува…",
    listening: "Слуша",
    transcribing: "Размислува",
    thinking: "Размислува",
    speaking: "Зборува",
    waiting: "{{name}} ве чека на екранот",
    ended: "Повикот заврши",
    muted: "Микрофонот е исклучен",
  },
  you: "Вие",
  spokenMark: "Кажано во повик",
  doneTalking: "Завршив",
  mute: "Исклучи микрофон",
  typeInstead: "Премини на пишување",
  end: "Заврши повик",
  openChat: "Отвори го разговорот",
  tryAgain: "Обиди се повторно",
  chooseVoice: "Избери глас",
  turnByTurn: "Разговарај наизменично",
  problems: {
    notSetUp: "{{name}} сѐ уште не може да слуша и зборува. Изберете глас за да разговарате.",
    notHeard: "Не се разбра. Кажете повторно.",
    notSent: "Тоа не стигна до {{name}}. Кажете повторно.",
    notSpoken: "Одговорот не се изговори. Текстот е во разговорот.",
    replyFailed: "{{name}} не успеа да одговори. Кажете повторно или завршете го повикот.",
    liveFailed:
      "Гласот во живо на {{name}} прекина. Обидете се повторно или разговарајте наизменично.",
  },
};
