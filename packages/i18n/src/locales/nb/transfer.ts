import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Flytt og overfør",
  intro:
    "Flytt arbeidsområdet til en annen Novogent-installasjon, eller overfør det til noen andre.",
  settings: {
    title: "Innstillinger for arbeidsområdet",
    explain:
      "Retningslinjene, mål og prosjekter, plassen hver Bot har i teamoversikten, hva den har ansvar for, og budsjettene, samlet i én fil. En annen Novogent henter dem inn som endringer fra eieren, og hver endring står i endringsloggen og kan angres der. Personer, stillinger og historikk blir værende her.",
    export: "Eksporter innstillinger",
    exporting: "Eksporterer…",
    exportFailed: "Kunne ikke eksportere innstillingene. Prøv igjen.",
    import: "Importer innstillinger",
    importing: "Importerer…",
    ownerOnly: "Bare eieren kan importere innstillinger.",
    notSettings: "Dette er ikke en innstillingsfil fra Novogent.",
    tooLong: "Retningslinjene i filen er for lange for instruksjonene til Botene.",
    unreachable: "Kan ikke lese Botene akkurat nå, så ingenting er importert. Prøv igjen om litt.",
    importFailed: "Kunne ikke importere innstillingene. Prøv igjen.",
    done: "Innstillingene er importert.",
    broughtIn: "Hentet inn: {{list}}.",
    nothing: "Arbeidsområdet har allerede disse innstillingene.",
    match:
      "Ingenting er endret ennå. Velg en egen Bot her for hver Bot i filen. Boter med samme ID får innstillingene fra filen.",
    choose: "Velg en Bot",
    notEnough:
      "Det er ikke nok tilgjengelige Boter. Koble til datamaskinene deres eller importer botfilene som mangler, og velg innstillingsfilen på nytt.",
    cycle:
      "Med disse valgene går teamoversikten i sirkel. Sjekk hvilke Boter du har valgt, og teamoversikten.",
    summary: {
      policy: "retningslinjene",
      goals_one: "{{count}} mål",
      goals_other: "{{count}} mål",
      projects_one: "{{count}} prosjekt",
      projects_other: "{{count}} prosjekter",
      bots_one: "plass og ansvar for {{count}} Bot",
      bots_other: "plass og ansvar for {{count}} Boter",
      budgets_one: "{{count}} budsjett",
      budgets_other: "{{count}} budsjetter",
    },
  },
  bots: {
    title: "Boter",
    explain:
      "Hver Bot flyttes som en egen fil, med instruksjoner, minne, ferdigheter og rutiner. Nøkler og innlogginger blir her.",
    export: "Eksporter",
    exportFailed: "Kunne ikke eksportere {{name}}. Prøv igjen.",
    import: "Hent inn en botfil",
  },
  owner: {
    title: "Eiere",
    you: "Du er en av eierne av denne installasjonen: du inviterer folk, endrer retningslinjene og budsjettene og svarer på det Botene spør eierne om.",
    member:
      "Eiere inviterer folk, endrer retningslinjene og budsjettene og svarer på det Botene spør eierne om.",
    unknown: "Kan ikke lese hvem som er eiere akkurat nå.",
    nobody: "Inviter noen først: bare en person med konto kan bli eier.",
    switch: "{{name}} er eier",
    last: "Installasjonen må ha en eier.",
    made: "{{name}} er nå eier.",
    removed: "{{name}} er nå medlem.",
    failed: "Kunne ikke endre dette. Prøv igjen.",
  },
  webhooks: {
    title: "Webhooker som må fornyes",
    explain:
      "Noen som ikke lenger er eier, kjenner hemmelighetene til disse webhookene og kan fortsatt starte rutinene. Åpne hver av dem, lag en ny hemmelighet og lim den inn i tjenesten som kaller den.",
    unknown: "Kan ikke sjekke hvilke webhooker som trenger en ny hemmelighet akkurat nå.",
  },
};
