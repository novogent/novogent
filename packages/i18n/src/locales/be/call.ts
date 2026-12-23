import type { Translated } from "../../translation";

export const call: Translated = {
  start: "Патэлефанаваць",
  startLabel: "Патэлефанаваць Боту {{name}}",
  heading: "Званок з Ботам {{name}}",
  back: "Вярнуцца да званка",
  onCall: "Ідзе званок",
  status: {
    connecting: "Падключэнне…",
    listening: "Слухае",
    transcribing: "Думае",
    thinking: "Думае",
    speaking: "Гаворыць",
    waiting: "{{name}} чакае вас на экране",
    ended: "Званок завершаны",
    muted: "Мікрафон выключаны",
  },
  you: "Вы",
  spokenMark: "Сказана падчас званка",
  doneTalking: "У мяне ўсё",
  mute: "Выключыць мікрафон",
  typeInstead: "Напісаць у чат",
  end: "Завяршыць званок",
  openChat: "Адкрыць чат",
  tryAgain: "Паўтарыць",
  chooseVoice: "Выбраць голас",
  turnByTurn: "Гаварыць па чарзе",
  problems: {
    notSetUp: "{{name}} пакуль не чуе і не гаворыць. Каб размаўляць, выберыце голас.",
    notHeard: "Не ўдалося разабраць. Скажыце яшчэ раз.",
    notSent: "Вашы словы не дайшлі да Бота {{name}}. Скажыце яшчэ раз.",
    notSpoken: "Не ўдалося агучыць адказ. Яго тэкст ёсць у чаце.",
    replyFailed: "{{name}} не можа адказаць. Скажыце яшчэ раз або завяршыце званок.",
    liveFailed:
      "Жывая размова з Ботам {{name}} перапынілася. Паспрабуйце яшчэ раз або гаварыце па чарзе.",
  },
};
