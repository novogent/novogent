import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Framsetningar",
  intro:
    "Síður sem Bottarnir þínir skráðu til að sýna sams konar niðurstöðu alltaf eins. Svar geymir aðeins tölurnar sínar og lítur því áfram út eins og þegar það var skrifað, þótt framsetningin breytist.",
  rowDetail: "Hvernig Bottar sýna niðurstöður sem koma aftur og aftur",
  count_one: "{{count}} framsetning",
  count_other: "{{count}} framsetningar",
  empty:
    "Engar framsetningar enn. Biddu Botta að sýna niðurstöðu alltaf á sama hátt, til dæmis árangur auglýsinga eftir herferðum, og hann skráir framsetninguna hér.",
  loadError: "Ekki tókst að sækja framsetningarnar.",
  sample: "Með sýnigögnum",
  name: "Heiti í svörum",
  fields: "Gögn sem hún les",
  by: "Skráð af: {{name}}",
  changed: "Breytt: {{when}}",
  someone: "einhver",
  remove: "Fjarlægja",
  removed: "Fjarlægt: {{view}}. Svör sem nota framsetninguna nú þegar halda henni.",
  removeFailed: "Ekki tókst að fjarlægja framsetninguna.",
  recentChanges: "Nýlegar breytingar á framsetningum",
  ready: {
    title: "Tilbúnar framsetningar",
    note: "Bættu einni við og allir Bottar geta sýnt niðurstöður sínar með henni.",
    add: "Bæta við",
    added: "Bætt við: {{view}}. Allir Bottar geta notað framsetninguna núna.",
    addFailed: "Ekki tókst að bæta framsetningunni „{{view}}“ við. Reyndu aftur.",
  },
};
