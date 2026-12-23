import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Skati",
  intro:
    "Lapas, ko Boti reģistrējuši, lai viena veida rezultātus vienmēr rādītu vienādi. Atbildē glabājas tikai tās dati, tāpēc tā izskatās tāpat kā rakstīšanas brīdī, arī ja skats vēlāk mainās.",
  rowDetail: "Kā Boti rāda rezultātus, kas atkārtojas",
  count_zero: "{{count}} skatu",
  count_one: "{{count}} skats",
  count_other: "{{count}} skati",
  empty:
    "Skatu vēl nav. Palūdziet Botam kādu rezultātu vienmēr rādīt noteiktā veidā, piemēram, reklāmas rezultātus pa kampaņām, un tas šeit reģistrēs skatu.",
  loadError: "Neizdevās ielādēt skatus.",
  sample: "Ar parauga datiem",
  name: "Nosaukums atbildēs",
  fields: "Dati, ko tas lasa",
  by: "Reģistrēja {{name}}",
  changed: "Mainīts: {{when}}",
  someone: "kāds",
  remove: "Noņemt",
  removed: "Skats „{{view}}” noņemts. Atbildēs, kas ar to jau izveidotas, tas paliks.",
  removeFailed: "Neizdevās noņemt skatu.",
  recentChanges: "Pēdējās izmaiņas skatos",
  ready: {
    title: "Gatavi skati",
    note: "Pievienojiet skatu, un visi Boti varēs ar to rādīt savus rezultātus.",
    add: "Pievienot",
    added: "Skats „{{view}}” pievienots. Tagad to var izmantot visi Boti.",
    addFailed: "Neizdevās pievienot skatu „{{view}}”. Mēģiniet vēlreiz.",
  },
};
