import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Flyt og overdrag",
  intro:
    "Flyt arbejdsområdet til en anden Novogent-installation, eller overdrag det til en anden person.",
  settings: {
    title: "Arbejdsområdets indstillinger",
    explain:
      "Retningslinjer, mål og projekter, budgetter og hver Bots plads i teamoversigten og det, den står for, i én fil. I en anden Novogent bliver det til ejerens egne ændringer, og hver af dem står i ændringsloggen og kan fortrydes. Personer, stillinger og historik bliver her.",
    export: "Eksporter indstillinger",
    exporting: "Eksporterer…",
    exportFailed: "Indstillingerne kunne ikke eksporteres. Prøv igen.",
    import: "Importer indstillinger",
    importing: "Importerer…",
    ownerOnly: "Kun ejeren kan importere indstillinger.",
    notSettings: "Det er ikke en fil med Novogent-indstillinger.",
    tooLong: "Retningslinjerne i filen er for lange til Botternes instruktioner.",
    unreachable: "Dine Bots kan ikke læses lige nu, så intet er importeret. Prøv igen om lidt.",
    importFailed: "Indstillingerne kunne ikke importeres. Prøv igen.",
    done: "Indstillingerne er importeret.",
    broughtIn: "Importeret: {{list}}.",
    nothing: "Arbejdsområdet har allerede disse indstillinger.",
    match:
      "Intet er ændret endnu. Vælg en Bot her for hver Bot i filen, og brug hver kun én gang. Bots med samme ID får deres indstillinger fra filen.",
    choose: "Vælg en Bot",
    notEnough:
      "Der er ikke nok ledige Bots. Forbind deres computere, eller importer de Bots, der mangler, fra deres filer, og vælg filen med indstillinger igen.",
    cycle: "Så ville teamoversigten gå i ring. Tjek dine valg af Bots og teamoversigten.",
    summary: {
      policy: "retningslinjerne",
      goals_one: "{{count}} mål",
      goals_other: "{{count}} mål",
      projects_one: "{{count}} projekt",
      projects_other: "{{count}} projekter",
      bots_one: "plads og ansvar for {{count}} Bot",
      bots_other: "plads og ansvar for {{count}} Bots",
      budgets_one: "{{count}} budget",
      budgets_other: "{{count}} budgetter",
    },
  },
  bots: {
    title: "Bots",
    explain:
      "Hver Bot flytter som sin egen fil med instruktioner, hukommelse, færdigheder og rutiner. Nøgler og logins bliver her.",
    export: "Eksporter",
    exportFailed: "{{name}} kunne ikke eksporteres. Prøv igen.",
    import: "Importer en Bot fra en fil",
  },
  owner: {
    title: "Ejere",
    you: "Du er ejer af denne installation: Du inviterer personer, ændrer retningslinjer og budgetter og svarer på det, Bots spørger ejerne om.",
    member:
      "Ejere inviterer personer, ændrer retningslinjer og budgetter og svarer på det, Bots spørger ejerne om.",
    unknown: "Ejerne kan ikke hentes lige nu.",
    nobody: "Inviter først en anden: Kun en person med en konto kan blive ejer.",
    switch: "{{name}} er ejer",
    last: "Installationen skal have mindst én ejer.",
    made: "{{name}} er nu ejer.",
    removed: "{{name}} er nu medlem.",
    failed: "Det kunne ikke ændres. Prøv igen.",
  },
  webhooks: {
    title: "Webhooks, der skal fornyes",
    explain:
      "En person, der ikke længere er ejer, kender hemmeligheden til disse webhooks og kan stadig starte rutinerne. Åbn dem én ad gangen, lav en ny hemmelighed, og sæt den ind i den tjeneste, der kalder webhooken.",
    unknown: "Det kan ikke tjekkes lige nu, hvilke webhooks der skal have en ny hemmelighed.",
  },
};
