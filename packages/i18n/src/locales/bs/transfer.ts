import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "Premještanje i predaja",
  intro:
    "Premjestite ovaj radni prostor na drugu instalaciju Novogenta ili ga predajte nekom drugom.",
  settings: {
    title: "Postavke radnog prostora",
    explain:
      "U jednom fajlu su ovlaštenja Botova, ciljevi, projekti i budžeti te mjesto u timu i zaduženja svakog Bota. Drugi Novogent ih uvozi kao promjene svog vlasnika. Svaka se vidi u historiji promjena i može se opozvati. Ljudi, radna mjesta i historija ostaju ovdje.",
    export: "Izvezi postavke",
    exporting: "Izvoz…",
    exportFailed: "Postavke nisu izvezene. Pokušajte ponovo.",
    import: "Uvezi postavke",
    importing: "Uvoz…",
    ownerOnly: "Postavke može uvesti samo vlasnik.",
    notSettings: "To nije fajl s postavkama Novogenta.",
    tooLong: "Ovlaštenja u tom fajlu su preduga za uputstva Botova.",
    unreachable:
      "Botovi trenutno nisu dostupni, pa ništa nije uvezeno. Pokušajte ponovo za koji trenutak.",
    importFailed: "Postavke nisu uvezene. Pokušajte ponovo.",
    done: "Postavke su uvezene.",
    broughtIn: "Uvezeno: {{list}}.",
    nothing: "Ovaj radni prostor već ima ove postavke.",
    match:
      "Još ništa nije promijenjeno. Za svakog Bota iz fajla odaberite po jednog Bota odavde, bez ponavljanja. Botovi s istim ID-om dobijaju svoje postavke iz fajla.",
    choose: "Odaberi Bota",
    notEnough:
      "Nema dovoljno dostupnih Botova. Povežite njihove računare ili uvezite fajlove Botova koji nedostaju pa ponovo odaberite fajl s postavkama.",
    cycle:
      "Ovako bi Botovi odgovarali jedni drugima ukrug. Provjerite odabrane Botove i strukturu tima.",
    summary: {
      policy: "ovlaštenja Botova",
      goals_one: "{{count}} cilj",
      goals_few: "{{count}} cilja",
      goals_other: "{{count}} ciljeva",
      projects_one: "{{count}} projekat",
      projects_few: "{{count}} projekta",
      projects_other: "{{count}} projekata",
      bots_one: "mjesto u timu i zaduženja za {{count}} Bota",
      bots_few: "mjesto u timu i zaduženja za {{count}} Bota",
      bots_other: "mjesto u timu i zaduženja za {{count}} Botova",
      budgets_one: "{{count}} budžet",
      budgets_few: "{{count}} budžeta",
      budgets_other: "{{count}} budžeta",
    },
  },
  bots: {
    title: "Botovi",
    explain:
      "Svaki Bot se premješta kao zaseban fajl, sa svojim uputstvima, memorijom, vještinama i rutinama. Ključevi i prijave ostaju ovdje.",
    export: "Izvezi",
    exportFailed: "Bot {{name}} nije izvezen. Pokušajte ponovo.",
    import: "Uvezi fajl Bota",
  },
  owner: {
    title: "Vlasnici",
    you: "Vi ste vlasnik ove instalacije: pozivate ljude, mijenjate ovlaštenja i budžete i odgovarate na ono što Botovi pitaju vlasnike.",
    member:
      "Vlasnici pozivaju ljude, mijenjaju ovlaštenja i budžete i odgovaraju na ono što ih Botovi pitaju.",
    unknown: "Vlasnici se trenutno ne mogu učitati.",
    nobody: "Prvo nekoga pozovite: vlasnik može biti samo osoba koja ima račun.",
    switch: "{{name}} ima ulogu vlasnika",
    last: "Instalacija mora imati barem jednog vlasnika.",
    made: "{{name}} sada ima ulogu vlasnika.",
    removed: "{{name}} sada ima ulogu člana.",
    failed: "Promjena nije sačuvana. Pokušajte ponovo.",
  },
  webhooks: {
    title: "Webhookovi koje treba obnoviti",
    explain:
      "Neko ko više nije vlasnik zna tajne ključeve ovih webhookova i još može pokretati rutine. Otvorite svaki webhook, napravite novi tajni ključ i zalijepite ga u uslugu koja ga poziva.",
    unknown: "Trenutno se ne može provjeriti kojim webhookovima treba novi tajni ključ.",
  },
};
