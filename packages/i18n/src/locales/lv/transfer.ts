import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Pārcelšana un nodošana",
  intro: "Pārceliet šo darbvietu uz citu Novogent instalāciju vai nododiet to kādam citam.",
  settings: {
    title: "Darbvietas iestatījumi",
    explain:
      "Vienā failā: darbības politika, mērķi un projekti, Botu pakļautība, tas, ko katrs Bots pārzina, un budžeti. Citā Novogent tie tiek importēti kā īpašnieka izmaiņas, un katru var atsaukt izmaiņu vēsturē. Cilvēki, amati un vēsture paliek šeit.",
    export: "Eksportēt iestatījumus",
    exporting: "Eksportē…",
    exportFailed: "Neizdevās eksportēt iestatījumus. Mēģiniet vēlreiz.",
    import: "Importēt iestatījumus",
    importing: "Importē…",
    ownerOnly: "Iestatījumus importē tikai īpašnieks.",
    notSettings: "Tas nav Novogent iestatījumu fails.",
    tooLong: "Darbības politika šajā failā ir pārāk gara, lai to iekļautu Botu norādījumos.",
    unreachable:
      "Pašlaik nevar nolasīt Botu datus, tāpēc nekas nav importēts. Pēc brīža mēģiniet vēlreiz.",
    importFailed: "Neizdevās importēt iestatījumus. Mēģiniet vēlreiz.",
    done: "Iestatījumi importēti.",
    broughtIn: "Importēts: {{list}}.",
    nothing: "Šai darbvietai jau ir šādi iestatījumi.",
    match:
      "Pagaidām nekas nav mainīts. Katram Botam no faila izvēlieties citu šejienes Botu. Boti, kuru ID sakrīt, saņem iestatījumus no faila.",
    choose: "Izvēlieties Botu",
    notEnough:
      "Nepietiek pieejamu Botu. Savienojiet to datorus vai importējiet trūkstošos Botu failus un tad vēlreiz izvēlieties iestatījumu failu.",
    cycle: "Šāda pakļautība veidotu apli. Pārbaudiet izvēlētos Botus un komandas struktūru.",
    summary: {
      policy: "darbības politika",
      goals_zero: "{{count}} mērķu",
      goals_one: "{{count}} mērķis",
      goals_other: "{{count}} mērķi",
      projects_zero: "{{count}} projektu",
      projects_one: "{{count}} projekts",
      projects_other: "{{count}} projekti",
      bots_zero: "{{count}} Botu pakļautība un pārziņa",
      bots_one: "{{count}} Bota pakļautība un pārziņa",
      bots_other: "{{count}} Botu pakļautība un pārziņa",
      budgets_zero: "{{count}} budžetu",
      budgets_one: "{{count}} budžets",
      budgets_other: "{{count}} budžeti",
    },
  },
  bots: {
    title: "Boti",
    explain:
      "Katrs Bots pārceļas savā failā ar norādījumiem, atmiņu, prasmēm un rutīnām. Atslēgas un pierakstīšanās dati paliek šeit.",
    export: "Eksportēt",
    exportFailed: "Neizdevās eksportēt Botu {{name}}. Mēģiniet vēlreiz.",
    import: "Importēt Bota failu",
  },
  owner: {
    title: "Īpašnieki",
    you: "Jūs esat šīs instalācijas īpašnieks: uzaicināt cilvēkus, maināt politiku un budžetus un atbildat uz Botu jautājumiem īpašniekiem.",
    member:
      "Īpašnieki uzaicina cilvēkus, maina politiku un budžetus un atbild uz Botu jautājumiem īpašniekiem.",
    unknown: "Pašlaik nevar ielādēt īpašniekus.",
    nobody: "Vispirms kādu uzaiciniet: par īpašnieku var kļūt tikai cilvēks, kuram ir konts.",
    switch: "{{name}} ir īpašnieks",
    last: "Instalācijai vajadzīgs vismaz viens īpašnieks.",
    made: "{{name}} tagad ir īpašnieks.",
    removed: "{{name}} tagad ir dalībnieks.",
    failed: "Neizdevās to mainīt. Mēģiniet vēlreiz.",
  },
  webhooks: {
    title: "Atjaunojamie webhook",
    explain:
      "Kāds, kurš vairs nav īpašnieks, zina šo webhook slepenās atslēgas un joprojām var palaist rutīnas. Atveriet katru webhook, izveidojiet jaunu slepeno atslēgu un ielīmējiet to pakalpojumā, kas to izsauc.",
    unknown: "Pašlaik nevar pārbaudīt, kuriem webhook vajadzīga jauna slepenā atslēga.",
  },
};
