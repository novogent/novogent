import type { Translated } from "../../translation";

export const call: Translated = {
  start: "کال کریں",
  startLabel: "{{name}} کو کال کریں",
  heading: "{{name}} کے ساتھ کال",
  back: "کال پر واپس جائیں",
  onCall: "کال پر",
  status: {
    connecting: "کنیکٹ ہو رہا ہے…",
    listening: "آپ کو سنا جا رہا ہے",
    transcribing: "سوچ میں ہے",
    thinking: "سوچ میں ہے",
    speaking: "جواب سنایا جا رہا ہے",
    waiting: "{{name}} کو اسکرین پر آپ کا انتظار ہے",
    ended: "کال ختم ہو گئی",
    muted: "میوٹ ہے",
  },
  you: "آپ",
  spokenMark: "کال میں کہا گیا",
  doneTalking: "میری بات مکمل ہوئی",
  mute: "میوٹ کریں",
  typeInstead: "لکھ کر بات کریں",
  end: "کال ختم کریں",
  openChat: "چیٹ کھولیں",
  tryAgain: "دوبارہ کوشش کریں",
  chooseVoice: "آواز چنیں",
  turnByTurn: "باری باری بات کریں",
  problems: {
    notSetUp:
      "{{name}} کے پاس ابھی سننے اور بولنے کی سہولت نہیں ہے۔ بات کرنے کے لیے کوئی آواز چنیں۔",
    notHeard: "بات صاف سنائی نہیں دی۔ دوبارہ کہیں۔",
    notSent: "آپ کی بات {{name}} تک نہیں پہنچی۔ دوبارہ کہیں۔",
    notSpoken: "یہ بول کر نہیں سنایا جا سکا۔ پورا جواب چیٹ میں موجود ہے۔",
    replyFailed: "{{name}} سے جواب نہ دیا جا سکا۔ دوبارہ کہیں یا کال ختم کریں۔",
    liveFailed: "{{name}} کی لائیو آواز بند ہو گئی۔ دوبارہ کوشش کریں یا باری باری بات کریں۔",
  },
};
