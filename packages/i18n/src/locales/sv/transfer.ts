import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Flytta och lämna över",
  intro:
    "Flytta arbetsytan till en annan Novogent-installation eller lämna över den till någon annan.",
  settings: {
    title: "Arbetsytans inställningar",
    explain:
      "Policyn, mål och projekt, varje Bots plats i organisationen och ansvar samt budgetarna, allt i en fil. När filen importeras i ett annat Novogent räknas allt som ägarens ändringar, och var och en går att ångra i ändringsloggen. Personer, roller och historik stannar här.",
    export: "Exportera inställningar",
    exporting: "Exporterar…",
    exportFailed: "Det gick inte att exportera inställningarna. Försök igen.",
    import: "Importera inställningar",
    importing: "Importerar…",
    ownerOnly: "Bara ägaren kan importera inställningar.",
    notSettings: "Filen är ingen inställningsfil från Novogent.",
    tooLong: "Policyn i filen är för lång för att få plats i Botarnas instruktioner.",
    unreachable:
      "Det går inte att läsa Botarna just nu, så inget har importerats. Försök igen om en stund.",
    importFailed: "Det gick inte att importera inställningarna. Försök igen.",
    done: "Inställningarna har importerats.",
    broughtIn: "Importerat: {{list}}.",
    nothing: "Arbetsytan har redan de här inställningarna.",
    match:
      "Inget har ändrats än. Välj en Bot här för varje Bot i filen, och välj varje Bot bara en gång. Botar med samma ID får sina inställningar från filen.",
    choose: "Välj en Bot",
    notEnough:
      "Det finns för få tillgängliga Botar. Anslut deras datorer eller importera de Botar som saknas och välj sedan inställningsfilen igen.",
    cycle:
      "Med de här valen uppstår en cirkel i organisationen. Kontrollera vilka Botar du har valt och hur organisationen ser ut.",
    summary: {
      policy: "policyn",
      goals_one: "{{count}} mål",
      goals_other: "{{count}} mål",
      projects_one: "{{count}} projekt",
      projects_other: "{{count}} projekt",
      bots_one: "plats och ansvar för {{count}} Bot",
      bots_other: "plats och ansvar för {{count}} Botar",
      budgets_one: "{{count}} budget",
      budgets_other: "{{count}} budgetar",
    },
  },
  bots: {
    title: "Botar",
    explain:
      "Varje Bot flyttas som en egen fil med instruktioner, minne, färdigheter och rutiner. Nycklar och inloggningar stannar här.",
    export: "Exportera",
    exportFailed: "Det gick inte att exportera {{name}}. Försök igen.",
    import: "Importera en Bot från fil",
  },
  owner: {
    title: "Ägare",
    you: "Du är en av ägarna till installationen: du bjuder in personer, ändrar policyn och budgetarna och svarar när Botarna frågar ägarna.",
    member:
      "Ägarna bjuder in personer, ändrar policyn och budgetarna och svarar när Botarna frågar ägarna.",
    unknown: "Det går inte att läsa ägarna just nu.",
    nobody: "Bjud in någon först: bara den som har ett konto kan bli ägare.",
    switch: "{{name}} är ägare",
    last: "Installationen måste ha en ägare.",
    made: "{{name}} är nu ägare.",
    removed: "{{name}} är nu medlem.",
    failed: "Det gick inte att ändra. Försök igen.",
  },
  webhooks: {
    title: "Webhookar att förnya",
    explain:
      "Någon som inte längre är ägare känner till hemligheterna för de här webhookarna och kan fortfarande starta rutinerna. Öppna var och en, skapa en ny hemlighet och klistra in den i tjänsten som anropar webhooken.",
    unknown: "Det går inte att kontrollera vilka webhookar som behöver en ny hemlighet just nu.",
  },
};
