import type { Translated } from "../../translation";

export const call: Translated = {
  start: "Glaoigh",
  startLabel: "Glaoigh ar an mBot {{name}}",
  heading: "Glao leis an mBot {{name}}",
  back: "Ar ais chuig an nglao",
  onCall: "Ar ghlao",
  status: {
    connecting: "Á cheangal…",
    listening: "Ag éisteacht",
    transcribing: "Ag smaoineamh",
    thinking: "Ag smaoineamh",
    speaking: "Ag caint",
    waiting: "Tá {{name}} ag fanacht leat ar an scáileán",
    ended: "Tá an glao thart",
    muted: "Micreafón múchta",
  },
  you: "Tusa",
  spokenMark: "Ráite ar ghlao",
  doneTalking: "Tá mo chuid ráite agam",
  mute: "Múch an micreafón",
  typeInstead: "Scríobh ina ionad",
  end: "Cuir deireadh leis an nglao",
  openChat: "Oscail an comhrá",
  tryAgain: "Bain triail eile as",
  chooseVoice: "Roghnaigh guth",
  turnByTurn: "Labhair gach re seal",
  problems: {
    notSetUp: "Níl {{name}} in ann cloisteáil ná labhairt fós. Roghnaigh guth chun labhairt leis.",
    notHeard: "Níor chualathas é sin i gceart. Abair arís é.",
    notSent: "Níor shroich sé sin {{name}}. Abair arís é.",
    notSpoken: "Níorbh fhéidir é sin a rá os ard. Tá na focail sa chomhrá.",
    replyFailed:
      "Ní raibh {{name}} in ann freagra a thabhairt. Abair arís é nó cuir deireadh leis an nglao.",
    liveFailed: "Stop guth beo an Bhot {{name}}. Bain triail eile as, nó labhair gach re seal.",
  },
};
