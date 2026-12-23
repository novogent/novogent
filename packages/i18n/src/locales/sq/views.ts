import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Pamjet",
  intro:
    "Faqe që i kanë krijuar Botët për ta treguar një lloj rezultati gjithmonë njësoj. Përgjigjja ruan vetëm shifrat e veta, ndaj duket si kur u shkrua, edhe nëse pamja ndryshon më vonë.",
  rowDetail: "Si i tregojnë Botët rezultatet që përsëriten",
  count_one: "{{count}} pamje",
  count_other: "{{count}} pamje",
  empty:
    "Nuk ke ende asnjë pamje. Kërkoji një Boti ta tregojë një rezultat gjithmonë në të njëjtën mënyrë, për shembull reklamat sipas fushatës, dhe ai e ruan pamjen këtu.",
  loadError: "Pamjet nuk u ngarkuan.",
  sample: "Me të dhëna shembull",
  name: "Emri në përgjigje",
  fields: "Të dhënat që lexon",
  by: "E krijoi {{name}}",
  changed: "Ndryshimi: {{when}}",
  someone: "dikush",
  remove: "Hiq",
  removed: "Pamja {{view}} u hoq. Përgjigjet e shkruara me të e ruajnë.",
  removeFailed: "Pamja nuk u hoq.",
  recentChanges: "Ndryshimet e fundit te pamjet",
  ready: {
    title: "Pamje të gatshme",
    note: "Shto një dhe çdo Bot mund t’i tregojë rezultatet me të.",
    add: "Shto",
    added: "Pamja {{view}} u shtua. Tani mund ta përdorë çdo Bot.",
    addFailed: "Pamja {{view}} nuk u shtua. Provo përsëri.",
  },
};
