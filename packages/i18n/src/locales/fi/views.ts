import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Näkymät",
  intro:
    "Sivuja, jotka Botit ovat tallentaneet näyttääkseen tietynlaiset tulokset aina samalla tavalla. Vastaus säilyttää vain omat lukunsa, joten se näyttää samalta kuin kirjoitushetkellä, vaikka näkymä myöhemmin muuttuisi.",
  rowDetail: "Miten Botit näyttävät toistuvat tulokset",
  count_one: "{{count}} näkymä",
  count_other: "{{count}} näkymää",
  empty:
    "Ei vielä näkymiä. Pyydä Bottia näyttämään jokin tulos aina tietyllä tavalla, esimerkiksi mainosten tulokset kampanjoittain, niin se tallentaa näkymän tänne.",
  loadError: "Näkymiä ei voitu ladata.",
  sample: "Esimerkkitiedoilla",
  name: "Nimi vastauksissa",
  fields: "Tiedot, joita se lukee",
  by: "Tallentaja: {{name}}",
  changed: "Muutettu: {{when}}",
  someone: "joku",
  remove: "Poista",
  removed: "{{view}} poistettu. Vastaukset, joissa se on jo käytössä, säilyvät ennallaan.",
  removeFailed: "Näkymää ei voitu poistaa.",
  recentChanges: "Näkymien viimeisimmät muutokset",
  ready: {
    title: "Valmiit näkymät",
    note: "Kun lisäät näkymän, kaikki Botit voivat näyttää tuloksensa sillä.",
    add: "Lisää",
    added: "{{view}} lisätty. Se on nyt kaikkien Bottien käytössä.",
    addFailed: "Näkymää {{view}} ei voitu lisätä. Yritä uudelleen.",
  },
};
