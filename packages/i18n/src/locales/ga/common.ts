import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Bain triail eile as",
  loadFailed: "Níor lódáladh cuid den leathanach seo.",
  loading: "Á lódáil…",
  refreshing: "An leathanach á lódáil arís…",
  back: "Siar",
  close: "Dún",
  fullScreen: "Lánscáileán",
  search: "Cuardaigh",
  noMatch: "Níl aon toradh ar “{{query}}”",
  serverDays: "Tá na laethanta anseo de réir chlog an fhreastalaí ({{zone}}).",
  colour: {
    system: "Oscail an roghnóir dathanna",
    label: "Dath saincheaptha, mar hex nó rgb",
    placeholder: "Saincheaptha, mar shampla #0ea5e9",
    invalid: "Scríobh dath mar seo: #0ea5e9 nó rgb(14, 165, 233).",
  },
  time: {
    hour: "Uair",
    minute: "Nóiméad",
    half: "r.n. nó i.n.",
  },
  date: {
    previousMonth: "An mhí roimhe",
    nextMonth: "An mhí dár gcionn",
  },
};
