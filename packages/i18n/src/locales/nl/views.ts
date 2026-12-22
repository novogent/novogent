import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Weergaven",
  intro:
    "Pagina’s die je Bots hebben gemaakt om een bepaald resultaat altijd op dezelfde manier te laten zien. Een antwoord bewaart zijn eigen cijfers en ziet er dus altijd uit zoals toen het werd geschreven, ook als de weergave later verandert.",
  rowDetail: "Hoe Bots terugkerende resultaten laten zien",
  count_one: "{{count}} weergave",
  count_other: "{{count}} weergaven",
  empty:
    "Nog geen weergaven. Vraag een Bot om een resultaat altijd op een vaste manier te laten zien, zoals advertentieresultaten per campagne. De weergave verschijnt dan hier.",
  loadError: "De weergaven laden is niet gelukt.",
  sample: "Met voorbeeldgegevens",
  name: "Naam in antwoorden",
  fields: "Gegevens die worden gelezen",
  by: "Gemaakt door {{name}}",
  changed: "Gewijzigd: {{when}}",
  someone: "iemand",
  remove: "Verwijderen",
  removed: "{{view}} verwijderd. Antwoorden die de weergave al gebruiken, blijven zoals ze zijn.",
  removeFailed: "De weergave verwijderen is niet gelukt.",
  recentChanges: "Recente wijzigingen in weergaven",
  ready: {
    title: "Kant-en-klare weergaven",
    note: "Voeg er een toe en elke Bot kan er resultaten mee laten zien.",
    add: "Toevoegen",
    added: "{{view}} toegevoegd. Elke Bot kan de weergave nu gebruiken.",
    addFailed: "{{view}} toevoegen is niet gelukt. Probeer het opnieuw.",
  },
};
