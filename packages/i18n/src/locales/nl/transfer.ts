import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Verhuizen en overdragen",
  intro:
    "Verhuis deze werkruimte naar een andere Novogent-installatie of draag die over aan iemand anders.",
  settings: {
    title: "Instellingen van de werkruimte",
    explain:
      "Het beleid, de doelen en projecten, de budgetten en van elke Bot de plek in het organogram en wat die beheert, samen in één bestand. Een andere Novogent neemt dit over als wijzigingen van de eigenaar. Elke wijziging komt daar in het logboek, waar je die ongedaan kunt maken. Mensen, functies en geschiedenis blijven hier.",
    export: "Instellingen exporteren",
    exporting: "Exporteren…",
    exportFailed: "De instellingen exporteren is niet gelukt. Probeer het opnieuw.",
    import: "Instellingen importeren",
    importing: "Importeren…",
    ownerOnly: "Alleen de eigenaar importeert instellingen.",
    notSettings: "Dit is geen bestand met Novogent-instellingen.",
    tooLong: "Het beleid in dat bestand is te lang voor de instructies van de Bots.",
    unreachable:
      "De Bots zijn nu niet bereikbaar, dus er is niets geïmporteerd. Probeer het zo opnieuw.",
    importFailed: "De instellingen importeren is niet gelukt. Probeer het opnieuw.",
    done: "Instellingen geïmporteerd.",
    broughtIn: "Overgenomen: {{list}}.",
    nothing: "Deze werkruimte heeft deze instellingen al.",
    match:
      "Er is nog niets gewijzigd. Kies voor elke Bot uit het bestand een Bot van deze werkruimte, telkens een andere. Bots met hetzelfde ID krijgen hun instellingen uit het bestand.",
    choose: "Kies een Bot",
    notEnough:
      "Er zijn niet genoeg Bots beschikbaar. Koppel hun computers of importeer de ontbrekende Bots en kies het bestand met instellingen opnieuw.",
    cycle:
      "Zo ontstaat er een kring in het organogram. Controleer de gekozen Bots en het organogram.",
    summary: {
      policy: "het beleid",
      goals_one: "{{count}} doel",
      goals_other: "{{count}} doelen",
      projects_one: "{{count}} project",
      projects_other: "{{count}} projecten",
      bots_one: "de plek van {{count}} Bot en wat die beheert",
      bots_other: "de plek van {{count}} Bots en wat ze beheren",
      budgets_one: "{{count}} budget",
      budgets_other: "{{count}} budgetten",
    },
  },
  bots: {
    title: "Bots",
    explain:
      "Elke Bot verhuist als een eigen bestand, met instructies, geheugen, vaardigheden en routines. Sleutels en inloggegevens blijven hier.",
    export: "Exporteren",
    exportFailed: "{{name}} exporteren is niet gelukt. Probeer het opnieuw.",
    import: "Bot uit bestand importeren",
  },
  owner: {
    title: "Eigenaren",
    you: "Je bent eigenaar van deze installatie: je nodigt mensen uit, wijzigt het beleid en de budgetten en beantwoordt wat Bots aan de eigenaren vragen.",
    member:
      "Eigenaren nodigen mensen uit, wijzigen het beleid en de budgetten en beantwoorden wat Bots aan de eigenaren vragen.",
    unknown: "De eigenaren laden lukt nu niet.",
    nobody: "Nodig eerst iemand uit: alleen iemand met een account kan eigenaar worden.",
    switch: "{{name}} is eigenaar",
    last: "De installatie heeft minstens één eigenaar nodig.",
    made: "{{name}} is nu eigenaar.",
    removed: "{{name}} is nu lid.",
    failed: "Wijzigen is niet gelukt. Probeer het opnieuw.",
  },
  webhooks: {
    title: "Webhooks om te vernieuwen",
    explain:
      "Iemand die geen eigenaar meer is, kent het geheim van deze webhooks en kan de routines nog steeds starten. Open elke webhook, maak een nieuw geheim en plak het in de dienst die de webhook aanroept.",
    unknown: "Controleren welke webhooks een nieuw geheim nodig hebben, lukt nu niet.",
  },
};
