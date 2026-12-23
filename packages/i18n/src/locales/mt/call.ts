import type { Translated } from "../../translation";

export const call: Translated = {
  start: "Ċempel",
  startLabel: "Ċempel lil {{name}}",
  heading: "Telefonata ma’ {{name}}",
  back: "Lura għat-telefonata",
  onCall: "Fuq telefonata",
  status: {
    connecting: "Qed jaqbad…",
    listening: "Qed jisma’",
    transcribing: "Qed jaħseb",
    thinking: "Qed jaħseb",
    speaking: "Qed jitkellem",
    waiting: "Il-Bot {{name}} għandu bżonnok fuq l-iskrin",
    ended: "It-telefonata spiċċat",
    muted: "Mikrofonu mitfi",
  },
  you: "Int",
  spokenMark: "Intqal f’telefonata",
  doneTalking: "Lestejt",
  mute: "Itfi l-mikrofonu",
  typeInstead: "Ikteb minflok",
  end: "Agħlaq it-telefonata",
  openChat: "Iftaħ iċ-chat",
  tryAgain: "Erġa’ pprova",
  chooseVoice: "Agħżel vuċi",
  turnByTurn: "Itkellmu wieħed wara l-ieħor",
  problems: {
    notSetUp: "Il-Bot {{name}} għadu ma jistax jisma’ jew jitkellem. Agħżel vuċi biex titkellmu.",
    notHeard: "Ma nftehmitx. Erġa’ għidha.",
    notSent: "Li għidt ma wasalx għand {{name}}. Erġa’ għidu.",
    notSpoken: "Ir-risposta ma setgħetx tingħad bil-vuċi. Issibha miktuba fiċ-chat.",
    replyFailed: "Il-Bot {{name}} ma setax iwieġeb. Erġa’ għidha jew agħlaq it-telefonata.",
    liveFailed:
      "Il-vuċi diretta ta’ {{name}} waqfet. Erġa’ pprova, jew itkellmu wieħed wara l-ieħor.",
  },
};
