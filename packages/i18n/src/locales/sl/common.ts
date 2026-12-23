import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Poskusi znova",
  loadFailed: "Dela strani ni bilo mogoče naložiti.",
  loading: "Nalaganje…",
  refreshing: "Vnovično nalaganje strani…",
  back: "Nazaj",
  close: "Zapri",
  fullScreen: "Celozaslonsko",
  search: "Iskanje",
  noMatch: "Ni zadetkov za »{{query}}«",
  serverDays: "Dnevi so prikazani po uri strežnika ({{zone}}).",
  colour: {
    system: "Odpri izbirnik barv",
    label: "Barva po meri v zapisu hex ali rgb",
    placeholder: "Po meri, npr. #0ea5e9",
    invalid: "Barvo zapišite kot #0ea5e9 ali rgb(14, 165, 233).",
  },
  time: {
    hour: "Ura",
    minute: "Minuta",
    half: "Dopoldne ali popoldne",
  },
  date: {
    previousMonth: "Prejšnji mesec",
    nextMonth: "Naslednji mesec",
  },
};
